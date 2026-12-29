import { copyFromPayload } from '../../src/db/copy'
import { run } from './db'

await run(async (pool) => {
  await copyFromPayload(pool)
  console.log('COPY_OK. Now run: pnpm cms:verify')
})
