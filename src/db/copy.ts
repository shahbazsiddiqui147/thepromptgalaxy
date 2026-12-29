import { readFile } from 'node:fs/promises'
import type pg from 'pg'

const sqlFile = (name: string) => readFile(new URL(`./sql/${name}`, import.meta.url), 'utf8')

/**
 * Copies Payload's data into the cms tables, all of it or none of it. Throws
 * with a list of what needs fixing if something cannot be carried over faithfully.
 */
export async function copyFromPayload(pool: pg.Pool): Promise<void> {
  const [views, copy] = await Promise.all([sqlFile('source-views.sql'), sqlFile('copy.sql')])
  const client = await pool.connect()
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    await client.query(views)
    await client.query(copy)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    // Close rather than reuse: the temporary views belong to this connection.
    client.release(true)
  }
}
