/**
 * Counting attempts, in memory: enough for one server, and a restart only
 * forgives. Every count is taken before the slow work it guards, with no await
 * in between, so requests sent all at once cannot slip past it.
 */
export const MAX_ATTEMPTS = 5
export const LOCK_MS = 10 * 60_000
const MAX_TRACKED = 10_000

/** Makes room in a full map: first what has run out, then the oldest. */
function trim<T>(map: Map<string, T>, over: (entry: T) => boolean): void {
  if (map.size < MAX_TRACKED) return
  for (const [key, entry] of map) if (over(entry)) map.delete(key)
  if (map.size >= MAX_TRACKED) map.delete(map.keys().next().value!)
}

/** At most `limit` takes per key in each window. */
export function createLimiter(limit: number, windowMs: number) {
  const windows = new Map<string, { count: number; resetsAt: number }>()
  return {
    take(key: string, now = Date.now()): boolean {
      let window = windows.get(key)
      if (!window || window.resetsAt <= now) {
        trim(windows, (other) => other.resetsAt <= now)
        window = { count: 0, resetsAt: now + windowMs }
        windows.set(key, window)
      }
      if (window.count >= limit) return false
      window.count += 1
      return true
    },
    /** Gives one take back: a successful sign-in is not a failure. */
    refund(key: string): void {
      const window = windows.get(key)
      if (window && window.count > 0) window.count -= 1
    },
    clear: () => windows.clear(),
  }
}

type Lock = { stamp: string; failures: number; lockedUntil: number | null }
const locks = new Map<string, Lock>()

/**
 * False while this key is locked. The key names an account and an address
 * together, so a stranger's guesses lock only the stranger. `stamp` is the
 * account's password hash: a new password (from the reset script, say) lifts
 * the lock.
 */
export function claimSignIn(key: string, stamp: string, now = Date.now()): boolean {
  let lock = locks.get(key)
  if (!lock || lock.stamp !== stamp || (lock.lockedUntil !== null && lock.lockedUntil <= now)) {
    trim(locks, (other) => other.lockedUntil !== null && other.lockedUntil <= now)
    lock = { stamp, failures: 0, lockedUntil: null }
    locks.set(key, lock)
  }
  if (lock.lockedUntil !== null) return false
  lock.failures += 1
  if (lock.failures >= MAX_ATTEMPTS) lock.lockedUntil = now + LOCK_MS
  return true
}

export const clearSignIn = (key: string): void => void locks.delete(key)
export const forgetSignIns = (): void => locks.clear()
