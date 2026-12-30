import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { migrateCms } from '../../src/db/migrate'
import { createTestDatabase, rows } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>
let publicBefore: unknown

const publicColumns = () =>
  rows(db.pool, `SELECT table_name, column_name, data_type FROM information_schema.columns
                 WHERE table_schema = 'public' ORDER BY 1, 2`)

before(async () => {
  db = await createTestDatabase()
  publicBefore = await publicColumns()
  await migrateCms(db.pool)
})
after(async () => db.drop())

test('creates the cms tables, and running again changes nothing', async () => {
  await migrateCms(db.pool)
  const tables = await rows<{ table_name: string }>(db.pool,
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'cms' ORDER BY 1`)
  assert.deepEqual(tables.map((t) => t.table_name).filter((name) => !/^(authors|guide)/.test(name)), [
    'ad_settings', 'categories', 'contact_messages', 'content_types', 'customer_sessions', 'customers', 'media',
    'migrations', 'prompt_examples', 'prompt_faqs', 'prompt_related', 'prompt_steps', 'prompt_submissions',
    'prompt_tools', 'prompts', 'saved_prompts', 'site_settings', 'styles', 'submission_images', 'tools',
    'user_sessions', 'users',
  ])
})

test('adds the guide tables', async () => {
  const tables = await rows<{ table_name: string }>(db.pool,
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'cms' AND table_name ~ '^(authors|guide)' ORDER BY 1`)
  assert.deepEqual(tables.map((t) => t.table_name), ['authors', 'guide_blocks', 'guide_faqs', 'guide_related', 'guides'])
})

test("leaves Payload's tables exactly as they were", async () => {
  assert.deepEqual(await publicColumns(), publicBefore)
})

test('a submitted image must be JPG, PNG or WebP and at most 5 MB', async () => {
  const [{ id }] = await rows<{ id: number }>(db.pool,
    `INSERT INTO cms.prompt_submissions (title, prompt_text) VALUES ('t', 'p') RETURNING id`)
  const add = (size: number, mime: string) =>
    db.pool.query(`INSERT INTO cms.submission_images (submission_id, data, mime_type) VALUES ($1, $2, $3)`,
      [id, Buffer.alloc(size), mime])
  await add(5 * 1024 * 1024, 'image/png')
  await assert.rejects(add(5 * 1024 * 1024 + 1, 'image/png'), /submission_images_size/)
  await assert.rejects(add(10, 'image/gif'), /submission_images_mime/)
})

test('a published prompt cannot be missing what its page needs', async () => {
  await assert.rejects(
    db.pool.query(`INSERT INTO cms.prompts (title, status) VALUES ('no slug', 'published')`),
    /prompts_published_complete/,
  )
  await db.pool.query(`INSERT INTO cms.prompts (title, status) VALUES ('a draft may be empty', 'draft')`)
})

test('deleting a customer removes their sessions and saved prompts', async () => {
  const [{ id: customer }] = await rows<{ id: number }>(db.pool,
    `INSERT INTO cms.customers (name, email, password_hash) VALUES ('c', 'c@example.test', 'x') RETURNING id`)
  const [{ id: prompt }] = await rows<{ id: number }>(db.pool, `INSERT INTO cms.prompts (title) VALUES ('p') RETURNING id`)
  await db.pool.query(`INSERT INTO cms.saved_prompts (customer_id, prompt_id) VALUES ($1, $2)`, [customer, prompt])
  await db.pool.query(`INSERT INTO cms.customer_sessions (token_hash, customer_id, expires_at) VALUES ('h', $1, now())`, [customer])
  await db.pool.query(`DELETE FROM cms.customers WHERE id = $1`, [customer])
  assert.equal((await rows(db.pool, `SELECT 1 FROM cms.saved_prompts`)).length, 0)
  assert.equal((await rows(db.pool, `SELECT 1 FROM cms.customer_sessions`)).length, 0)
})

test('an image a prompt uses cannot be deleted', async () => {
  const [{ id }] = await rows<{ id: number }>(db.pool,
    `INSERT INTO cms.media (filename, alt) VALUES ('used.webp', 'a') RETURNING id`)
  await db.pool.query(`INSERT INTO cms.prompts (title, reference_media_id) VALUES ('uses it', $1)`, [id])
  await assert.rejects(db.pool.query(`DELETE FROM cms.media WHERE id = $1`, [id]), /foreign key/)
})
