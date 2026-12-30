import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import './errors'
import * as schema from './schema'

export type Db = NodePgDatabase<typeof schema>

type Handle = { pool: pg.Pool; db: Db }

// Kept on globalThis so that reloading modules in development does not open a new pool each time.
const store = globalThis as typeof globalThis & { __tpgDb?: Handle }

/** Connects on first use: the build imports the pages but has no database. */
export function getDb(): Db {
  if (!store.__tpgDb) {
    const connectionString = process.env.DATABASE_URI
    if (!connectionString) throw new Error('DATABASE_URI environment variable is required')
    const pool = new pg.Pool({ connectionString })
    // An idle connection can be dropped by the server; without a listener that ends the process.
    pool.on('error', (error) => console.error('database connection error', error.message))
    store.__tpgDb = { pool, db: drizzle(pool, { schema }) }
  }
  return store.__tpgDb.db
}

export async function closeDb(): Promise<void> {
  const handle = store.__tpgDb
  store.__tpgDb = undefined
  await handle?.pool.end()
}
