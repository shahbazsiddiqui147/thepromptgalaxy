/**
 * The lockout shared by admin and visitor sign-in. An attempt is counted before
 * the password is checked, in one statement, so guesses sent in parallel cannot
 * all slip through before the count catches up.
 */
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { customers, users } from '@/db/schema'

export const MAX_ATTEMPTS = 5
export const LOCK_MS = 10 * 60_000

type AccountTable = typeof users | typeof customers

/** False while the account is locked. */
export async function claimAttempt(table: AccountTable, id: number, now: Date): Promise<boolean> {
  const t = table as typeof users
  // A lock that has run out starts a fresh count.
  const count = sql<number>`CASE WHEN ${t.lockedUntil} IS NULL THEN ${t.failedAttempts} + 1 ELSE 1 END`
  const until = new Date(now.getTime() + LOCK_MS).toISOString()
  const claimed = await getDb()
    .update(t)
    .set({ failedAttempts: count, lockedUntil: sql`CASE WHEN ${count} >= ${MAX_ATTEMPTS} THEN ${until}::timestamptz END` })
    .where(and(eq(t.id, id), or(isNull(t.lockedUntil), lte(t.lockedUntil, now))))
    .returning({ id: t.id })
  return claimed.length === 1
}
