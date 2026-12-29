/**
 * Admin sign-in and sessions. Visitor accounts are separate (lib/accounts.ts).
 * No Next imports: the cookie handling is in ./session.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, eq, lte, ne, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { users, userSessions } from '@/db/schema'
import { claimAttempt } from '@/lib/auth/lockout'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

export const IDLE_SECONDS = 2 * 60 * 60
export const MAX_SECONDS = 12 * 60 * 60

const ADDRESS_LIMIT = 20
const ADDRESS_WINDOW_MS = 15 * 60_000
const MAX_TRACKED = 10_000

export type AdminUser = { id: number; email: string; name: string | null }

// Per address, in memory: enough for one server, and a restart only forgives.
const addresses = new Map<string, { failures: number; resetsAt: number }>()

export const forgetAddresses = () => addresses.clear()

function addressEntry(address: string, now: number) {
  let entry = addresses.get(address)
  if (!entry || entry.resetsAt <= now) {
    if (addresses.size >= MAX_TRACKED) addresses.clear()
    entry = { failures: 0, resetsAt: now + ADDRESS_WINDOW_MS }
    addresses.set(address, entry)
  }
  return entry
}

// Checked against when there is no such account, so both cases take as long.
let decoy: Promise<string> | undefined

/** The admin's id, or null for a wrong password, unknown address, locked account or too many tries. */
export async function signIn(email: string, password: string, address: string, now = new Date()): Promise<number | null> {
  const entry = addressEntry(address, now.getTime())
  if (entry.failures >= ADDRESS_LIMIT) return null
  entry.failures += 1

  const db = getDb()
  const [account] = await db.select().from(users).where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
  if (!account) {
    await verifyPassword(password, await (decoy ??= hashPassword(randomBytes(16).toString('hex'))))
    return null
  }
  if (!(await claimAttempt(users, account.id, now))) return null
  if (!(await verifyPassword(password, account.passwordHash))) return null

  entry.failures -= 1
  // Accounts copied from Payload move to the current hash at their first sign-in.
  const rehash = account.passwordHash.startsWith('scrypt$') ? {} : { passwordHash: await hashPassword(password) }
  await db.update(users).set({ failedAttempts: 0, lockedUntil: null, ...rehash }).where(eq(users.id, account.id))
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
