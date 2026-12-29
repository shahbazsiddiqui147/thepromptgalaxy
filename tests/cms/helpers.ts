import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import pg from 'pg'

/** Refuses anything but this machine: the tests create and drop databases. */
function adminUri(): URL {
  const uri = process.env.TEST_DATABASE_URI
  if (!uri) throw new Error('Set TEST_DATABASE_URI, e.g. postgresql://tpg@127.0.0.1:55499/postgres')
  const url = new URL(uri)
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error(`TEST_DATABASE_URI must point at this machine, not ${url.hostname}`)
  }
  return url
}

async function asAdmin(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: adminUri().toString() })
  await client.connect()
  try {
    await client.query(sql)
  } finally {
    await client.end()
  }
}

/** A fresh database holding Payload's tables and nothing else. */
export async function createTestDatabase(): Promise<{ pool: pg.Pool; url: string; drop: () => Promise<void> }> {
  const name = `tpg_cms_test_${randomBytes(6).toString('hex')}`
  await asAdmin(`CREATE DATABASE ${name}`)
  const url = adminUri()
  url.pathname = `/${name}`
  const pool = new pg.Pool({ connectionString: url.toString() })
  await pool.query(await readFile(new URL('./payload-schema.sql', import.meta.url), 'utf8'))
  return {
    pool,
    url: url.toString(),
    async drop() {
      await pool.end()
      await asAdmin(`DROP DATABASE ${name} WITH (FORCE)`)
    },
  }
}

export async function rows<T = Record<string, unknown>>(pool: pg.Pool, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool.query(sql, params)).rows as T[]
}
