/**
 * Drizzle puts every query's values into the error it throws, and PostgreSQL adds
 * the offending row to its own. Either would put visitors' names, addresses and
 * password hashes in the server log, so failed queries are re-thrown here with
 * the code, the rule broken and the query's text, which holds no values.
 */
import { PgPreparedQuery } from 'drizzle-orm/pg-core'

export class DatabaseError extends Error {
  readonly code?: string
  readonly constraint?: string

  constructor(query: string, cause: unknown) {
    const { code, constraint } = (cause ?? {}) as { code?: string; constraint?: string }
    super(`Database query failed (${[code ?? 'no code', constraint].filter(Boolean).join(', ')}): ${query}`)
    this.name = 'DatabaseError'
    this.code = code
    this.constraint = constraint
  }
}

type Run = (this: unknown, query: string, params: unknown[], run: () => Promise<unknown>) => Promise<unknown>

// Every query drizzle runs goes through this one method. tests/cms/security.test.ts
// fails if an upgrade changes that.
const prototype = PgPreparedQuery.prototype as unknown as { queryWithCache: Run; scrubbed?: boolean }

if (!prototype.scrubbed) {
  const original = prototype.queryWithCache
  prototype.queryWithCache = async function (query, params, run) {
    try {
      return await original.call(this, query, params, run)
    } catch (error) {
      throw new DatabaseError(query, (error as { cause?: unknown }).cause ?? error)
    }
  }
  prototype.scrubbed = true
}
