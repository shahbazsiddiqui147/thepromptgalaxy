import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import type pg from 'pg'

/**
 * Applies the SQL files in ./migrations that have not run yet. The record of
 * what ran is kept inside `cms`, so `DROP SCHEMA cms CASCADE` starts over cleanly.
 */
export async function migrateCms(pool: pg.Pool): Promise<void> {
  await migrate(drizzle(pool), {
    migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)),
    migrationsSchema: 'cms',
    migrationsTable: 'migrations',
  })
}
