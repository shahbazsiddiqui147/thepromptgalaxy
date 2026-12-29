/** An error whose message is meant to be shown to the admin. */
export class AdminError extends Error {}

/** Drizzle wraps the database's error, so the code sits on the cause. */
function pgCode(error: unknown): string | undefined {
  const found = error as { code?: string; cause?: { code?: string } } | null
  return found?.cause?.code ?? found?.code
}

/** What to show for any failure. Unexpected ones are logged, not shown. */
export function friendly(error: unknown): string {
  if (error instanceof AdminError) return error.message
  const code = pgCode(error)
  if (code === '23505') return 'A record with that name or email already exists.'
  if (code === '23503') return 'This record is still used elsewhere, so it can’t be deleted.'
  console.error('admin action failed', error)
  return 'Something went wrong. Check the fields and try again.'
}
