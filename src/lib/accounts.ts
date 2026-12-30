/**
 * Public visitor accounts: sign-up, sign-in with a lockout, sessions and saved
 * prompts. Admin accounts are separate (cms.users) and are never touched here.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, asc, eq, lte, max, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { customers, customerSessions, prompts, savedPrompts } from '@/db/schema'
import { claimSignIn, clearSignIn, createLimiter } from './auth/attempts'
import { atLeast, SIGN_IN_FLOOR_MS } from './auth/floor'
import { decoyVerify, hashPassword, needsRehash, verifyPassword } from './auth/password'

export const SESSION_SECONDS = 7200

export type Customer = { id: number; name: string; email: string }

const normalize = (email: string) => email.trim().toLowerCase()
const byEmail = (email: string) => eq(sql`lower(${customers.email})`, normalize(email))
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')

/** The new account's id, or null when the address is taken. */
export async function createCustomer(name: string, email: string, password: string): Promise<number | null> {
  const [row] = await getDb()
    .insert(customers)
    .values({ name, email: normalize(email), passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning({ id: customers.id })
  return row?.id ?? null
}

// Failed sign-ins from one address, whichever account they aim at.
const addresses = createLimiter(20, 15 * 60_000)

/**
 * The account's id, or null for a wrong password, an unknown address, too many
 * tries from this address, or this address being locked out of this account.
 */
export function authenticate(email: string, password: string, address: string, now = new Date()): Promise<number | null> {
  // Every answer takes the same time, so it says nothing about whether the account exists.
  return atLeast(SIGN_IN_FLOOR_MS, check(email, password, address, now))
}

async function check(email: string, password: string, address: string, now: Date): Promise<number | null> {
  if (!addresses.take(address, now.getTime())) return null
  const db = getDb()
  const [account] = await db.select().from(customers).where(byEmail(email))
  const pair = account && `customer:${account.id}:${address}`
  if (!account || !pair || !claimSignIn(pair, account.passwordHash, now.getTime())) {
    await decoyVerify(password)
    return null
  }
  if (!(await verifyPassword(password, account.passwordHash))) return null

  clearSignIn(pair)
  addresses.refund(address)
  // Older hashes, Payload's included, move to the current one at the next sign-in.
  if (needsRehash(account.passwordHash)) {
    await db.update(customers).set({ passwordHash: await hashPassword(password) }).where(eq(customers.id, account.id))
  }
  return account.id
}

/** The token goes in the visitor's cookie; only its hash is stored. */
export async function createSession(customerId: number, now = new Date()): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb()
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(now.getTime() + SESSION_SECONDS * 1000)
  await db.delete(customerSessions).where(and(eq(customerSessions.customerId, customerId), lte(customerSessions.expiresAt, now)))
  await db.insert(customerSessions).values({ tokenHash: tokenHash(token), customerId, expiresAt })
  return { token, expiresAt }
}

export async function customerForToken(token: string, now = new Date()): Promise<Customer | null> {
  const [row] = await getDb()
    .select({ id: customers.id, name: customers.name, email: customers.email, expiresAt: customerSessions.expiresAt })
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(eq(customerSessions.tokenHash, tokenHash(token)))
  if (!row || row.expiresAt <= now) return null
  return { id: row.id, name: row.name, email: row.email }
}

export async function endSession(token: string): Promise<void> {
  await getDb().delete(customerSessions).where(eq(customerSessions.tokenHash, tokenHash(token)))
}

/** Oldest save first. */
export async function savedPromptIds(customerId: number): Promise<number[]> {
  const rows = await getDb()
    .select({ id: savedPrompts.promptId })
    .from(savedPrompts)
    .where(eq(savedPrompts.customerId, customerId))
    .orderBy(asc(savedPrompts.position), asc(savedPrompts.createdAt))
  return rows.map((row) => row.id)
}

export async function toggleSaved(customerId: number, promptId: number): Promise<'saved' | 'removed' | 'not_found'> {
  const db = getDb()
  const mine = and(eq(savedPrompts.customerId, customerId), eq(savedPrompts.promptId, promptId))
  const removed = await db.delete(savedPrompts).where(mine).returning({ id: savedPrompts.promptId })
  if (removed.length > 0) return 'removed'

  if (!Number.isSafeInteger(promptId) || promptId > 2_147_483_647) return 'not_found'
  const [exists] = await db.select({ id: prompts.id }).from(prompts).where(eq(prompts.id, promptId))
  if (!exists) return 'not_found'

  const [last] = await db.select({ position: max(savedPrompts.position) }).from(savedPrompts).where(eq(savedPrompts.customerId, customerId))
  await db.insert(savedPrompts).values({ customerId, promptId, position: (last.position ?? 0) + 1 }).onConflictDoNothing()
  return 'saved'
}
