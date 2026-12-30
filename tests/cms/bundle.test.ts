import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { promisify } from 'node:util'
import { bundleTools } from '../../scripts/cms/bundle.mjs'
import { seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

const run = promisify(execFile)
let db: Awaited<ReturnType<typeof createTestDatabase>>
let out: string

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  // Inside the project, so the bundle finds `pg` the way it does in the image.
  out = await mkdtemp(path.join(process.cwd(), '.tools-test-'))
  await bundleTools(out)
})

after(async () => {
  await db.drop()
  await rm(out, { recursive: true, force: true })
})

test('the bundled tools copy and verify a database with plain node', async () => {
  const { stdout } = await run(process.execPath, [path.join(out, 'cutover.mjs')], {
    env: { ...process.env, DATABASE_URI: db.url, MEDIA_BASE_URL: '', NODE_OPTIONS: '' },
  })
  assert.match(stdout, /^MIGRATE_OK/m)
  assert.match(stdout, /^VERIFY_OK/m)
  assert.match(stdout, /^CUTOVER_OK/m)
  const [{ n }] = await rows<{ n: number }>(db.pool, 'SELECT count(*)::int AS n FROM cms.prompts')
  assert.ok(n > 0)
})
