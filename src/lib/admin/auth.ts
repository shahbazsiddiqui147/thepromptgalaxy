/**
 * Admin sign-in and sessions. Visitor accounts are separate (lib/accounts.ts).
 * No Next imports: the cookie handling is in ./session.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, eq, lte, ne, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { users, userSessions } from '@/db/schema'
import { claimSignIn, clearSignIn, createLimiter, forgetSignIns } from '@/lib/auth/attempts'
import { atLeast, SIGN_IN_FLOOR_MS } from '@/lib/auth/floor'
import { decoyVerify, hashPassword, needsRehash, verifyPassword } from '@/lib/auth/password'

export const IDLE_SECONDS = 2 * 60 * 60
export const MAX_SECONDS = 12 * 60 * 60

export type AdminUser = { id: number; email: string; name: string | null }

// Failed sign-ins from one address, whichever account they aim at.
const addresses = createLimiter(20, 15 * 60_000)

export const forgetAttempts = () => {
  addresses.clear()
  forgetSignIns()
}

/**
 * The admin's id, or null for a wrong password, unknown address, too many tries
 * from this address, or this address being locked out of this account.
 */
export function signIn(email: string, password: string, address: string, now = new Date()): Promise<number | null> {
  // Every answer takes the same time, so it says nothing about whether the account exists.
  return atLeast(SIGN_IN_FLOOR_MS, check(email, password, address, now))
}

async function check(email: string, password: string, address: string, now: Date): Promise<number | null> {
  if (!addresses.take(address, now.getTime())) return null

  const db = getDb()
  const [account] = await db.select().from(users).where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
  const pair = account && `admin:${account.id}:${address}`
  if (!account || !pair || !claimSignIn(pair, account.passwordHash, now.getTime())) {
    await decoyVerify(password)
    return null
  }
  if (!(await verifyPassword(password, account.passwordHash))) return null

  clearSignIn(pair)
  addresses.refund(address)
  // Older hashes, Payload's included, move to the current one at the next sign-in.
  if (needsRehash(account.passwordHash)) {
    await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, account.id))
  }
  return account.id
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
const later = (from: Date, seconds: number) => new Date(from.getTime() + seconds * 1000)

/** The token goes in the cookie; only its hash is stored. */
export async function createAdminSession(userId: number, now = new Date()): Promise<string> {
  const db = getDb()
  const token = randomBytes(32).toString('base64url')
  await db.delete(userSessions).where(and(eq(userSessions.userId, userId), lte(userSessions.expiresAt, now)))
  await db.insert(userSessions).values({ tokenHash: tokenHash(token), userId, createdAt: now, expiresAt: later(now, IDLE_SECONDS) })
  return token
}

/** Null when the session is unknown or over. Using a session keeps it alive, up to its total limit. */
export async function userForToken(token: string, now = new Date()): Promise<AdminUser | null> {
  const db = getDb()
  const [row] = await db
    .select({ id: users.id, email: users.email, name: users.name, expiresAt: userSessions.expiresAt, createdAt: userSessions.createdAt })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(eq(userSessions.tokenHash, tokenHash(token)))
  if (!row) return null
  const end = later(row.createdAt, MAX_SECONDS)
  if (row.expiresAt <= now || end <= now) return null

  const extended = new Date(Math.min(later(now, IDLE_SECONDS).getTime(), end.getTime()))
  // Not on every request: five minutes of drift is not worth a write.
  if (extended.getTime() - row.expiresAt.getTime() > 5 * 60_000) {
    await db.update(userSessions).set({ expiresAt: extended }).where(eq(userSessions.tokenHash, tokenHash(token)))
  }
  return { id: row.id, email: row.email, name: row.name }
}

export async function endAdminSession(token: string): Promise<void> {
  await getDb().delete(userSessions).where(eq(userSessions.tokenHash, tokenHash(token)))
}

/** Signs the account out everywhere, except the session given. */
export async function endAdminSessions(userId: number, keep?: string): Promise<void> {
  const mine = eq(userSessions.userId, userId)
  await getDb().delete(userSessions).where(keep ? and(mine, ne(userSessions.tokenHash, tokenHash(keep))) : mine)
}
