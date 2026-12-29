import pg from 'pg'

/** Connects to DATABASE_URI and says where that is, without the credentials. */
export function connect(): pg.Pool {
  const uri = process.env.DATABASE_URI
  if (!uri) {
    console.error('Set DATABASE_URI.')
    process.exit(1)
  }
  const url = new URL(uri)
  console.log(`database: ${url.hostname}:${url.port || 5432}${url.pathname}`)
  return new pg.Pool({ connectionString: uri })
}

export async function run(task: (pool: pg.Pool) => Promise<void>): Promise<void> {
  const pool = connect()
  try {
    await task(pool)
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}
