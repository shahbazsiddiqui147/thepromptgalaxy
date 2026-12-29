import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { copyFromPayload } from '../../src/db/copy'
import { migrateCms } from '../../src/db/migrate'
import { checkMediaUrls, verifyCopy } from '../../src/db/verify'
import { seedPayload } from './fixtures'
import { createTestDatabase } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
})
after(async () => db.drop())

const differences = async () =>
  Object.fromEntries((await verifyCopy(db.pool)).filter((c) => c.differing.length > 0).map((c) => [c.table, c.differing]))

test('a fresh copy matches its source in every table', async () => {
  const report = await verifyCopy(db.pool)
  assert.deepEqual(report.filter((c) => c.differing.length > 0 || c.source !== c.copied), [])
  assert.deepEqual(report.map((c) => c.table), [
    'users', 'media', 'categories', 'styles', 'tools', 'content_types', 'prompts', 'prompt_tools', 'prompt_steps',
    'prompt_examples', 'prompt_faqs', 'prompt_related', 'customers', 'saved_prompts', 'site_settings', 'ad_settings',
  ])
  assert.deepEqual(report.find((c) => c.table === 'prompts'), { table: 'prompts', source: 4, copied: 4, differing: [] })
})

test('names the rows that were altered, lost or added, without showing their contents', async () => {
  await db.pool.query(`UPDATE cms.prompts SET blurb = 'changed' WHERE id = 10;
                       DELETE FROM cms.prompt_faqs WHERE prompt_id = 10 AND position = 2;
                       UPDATE cms.users SET password_hash = 'scrypt$secret' WHERE id = 1;
                       INSERT INTO cms.prompt_related (prompt_id, position, related_prompt_id) VALUES (11, 1, 10)`)
  assert.deepEqual(await differences(), { users: ['1'], prompts: ['10'], prompt_faqs: ['10/2'], prompt_related: ['11/1'] })
  assert.doesNotMatch(JSON.stringify(await verifyCopy(db.pool)), /secret|pbkdf2/)
})

test('lists the media files that do not answer', async () => {
  const seen: string[] = []
  const server = createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`)
    response.writeHead(request.url === '/face.webp' ? 404 : 200).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const result = await checkMediaUrls(db.pool, `http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
    assert.deepEqual(result, { checked: 5, failed: [{ file: 'face.webp', status: '404' }] })
    assert.deepEqual(seen.sort(), [
      'HEAD /cover-400x500.webp', 'HEAD /cover-800x1000.webp', 'HEAD /cover.webp', 'HEAD /example.webp', 'HEAD /face.webp',
    ])
  } finally {
    server.close()
  }
})
