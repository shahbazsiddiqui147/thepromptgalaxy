/** No sign-in answers sooner than this, whatever it found out on the way. */
export const SIGN_IN_FLOOR_MS = 1000

/** The work's result or error, but not before `ms` have passed. */
export async function atLeast<T>(ms: number, work: Promise<T>): Promise<T> {
  const held = new Promise<void>((resolve) => setTimeout(resolve, ms))
  try {
    return await work
  } finally {
    await held
  }
}
