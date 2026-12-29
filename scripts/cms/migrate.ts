import { migrateCms } from '../../src/db/migrate'
import { run } from './db'

await run(async (pool) => {
  await migrateCms(pool)
  console.log('MIGRATE_OK')
})
