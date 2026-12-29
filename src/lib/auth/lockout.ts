/**
 * The limit on "change my password": whoever holds a session gets five guesses
 * at the current password. Counted on the account, in one statement, so guesses
 * sent in parallel cannot all slip through. Sign-in is counted in ./attempts.
 */
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { users } from '@/db/schema'
import { LOCK_MS, MAX_ATTEMPTS } from './attempts'

/** False while the account is locked. */
export async function claimAttempt(id: number, now: Date): Promise<boolean> {
  // A lock that has run out starts a fresh count.
  const count = sql<number>`CASE WHEN ${users.lockedUntil} IS NULL THEN ${users.failedAttempts} + 1 ELSE 1 END`
  const until = new Date(now.getTime() + LOCK_MS).toISOString()
  const claimed = await getDb()
    .update(users)
    .set({ failedAttempts: count, lockedUntil: sql`CASE WHEN ${count} >= ${MAX_ATTEMPTS} THEN ${until}::timestamptz END` })
    .where(and(eq(users.id, id), or(isNull(users.lockedUntil), lte(users.lockedUntil, now))))
    .returning({ id: users.id })
  return claimed.length === 1
}
