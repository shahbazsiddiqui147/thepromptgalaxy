import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import sharp from 'sharp'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import * as inbox from '@/lib/admin/inbox'
import { loadPrompt } from '@/lib/admin/prompts'
import { receiveContact } from '@/lib/forms/contact'
import { FormError, readForm } from '@/lib/forms/guard'
import { formRoute } from '@/lib/forms/route'
import { receiveSubmission } from '@/lib/forms/submissions'
import { seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>
let mediaDir: string
let photo: Buffer

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
  process.env.SESSION_SECRET = 's'.repeat(40)
  mediaDir = await mkdtemp(path.join(tmpdir(), 'tpg-forms-'))
  process.env.MEDIA_DIR = mediaDir
  delete process.env.R2_BUCKET
  // A photo carrying metadata, as a phone would send it.
  photo = await sharp({ create: { width: 640, height: 800, channels: 3, background: '#884422' } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'somebody at home' } })
    .toBuffer()
})

after(async () => {
  await closeDb()
  await db.drop()
  await rm(mediaDir, { recursive: true, force: true })
})

beforeEach(async () => {
  await db.pool.query('DELETE FROM cms.contact_messages; DELETE FROM cms.prompt_submissions')
})

const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 12, minutes))
const message = (over: Record<string, string> = {}) => ({
  name: 'Ada', email: 'ada@example.test', reason: 'General', message: 'Hello there', elapsed: '8000', ...over,
})
const submission = (over: Record<string, string> = {}) => ({
  title: 'Window Light Portrait', category: '5', tool: '1', style: '3', prompt: 'A portrait by a window.', kind: 'single', elapsed: '20000', ...over,
})
const send = (over: Record<string, string> = {}, address = '203.0.113.5', now = at(0)) => receiveContact(message(over), address, now)
const submit = (over: Record<string, string> = {}, file: Buffer | null = photo, address = '203.0.113.5', now = at(0)) =>
  receiveSubmission(submission(over), file, address, now)
const refused = (work: Promise<unknown>, pattern: RegExp) =>
  assert.rejects(work, (error) => error instanceof FormError && pattern.test(error.message))
const count = async (table: string) => (await rows<{ n: number }>(db.pool, `SELECT count(*)::int AS n FROM cms.${table}`))[0].n

test('a message is stored as new, with a scrambled address and never the address itself', async () => {
  await send({ name: '  Ada  ' })
  const [row] = await rows<Record<string, string>>(db.pool, 'SELECT * FROM cms.contact_messages')
  assert.equal(row.name, 'Ada')
  assert.equal(row.state, 'new')
  assert.match(row.ip_hash, /^[\w-]{40,}$/)
  assert.ok(!JSON.stringify(row).includes('203.0.113.5'))
})

test('a filled honeypot looks like success and stores nothing', async () => {
  await send({ company_fax: '555' })
  await submit({ company_fax: '555' })
  assert.equal(await count('contact_messages'), 0)
  assert.equal(await count('prompt_submissions'), 0)
})

test('a form sent faster than a person could fill it is refused', async () => {
  await refused(send({ elapsed: '900' }), /moment/)
  await refused(send({ elapsed: '' }), /moment/)
  await refused(submit({ elapsed: '900' }), /moment/)
})

test('missing, over-long and nonsense fields are refused', async () => {
  await refused(send({ name: ' ' }), /name/i)
  await refused(send({ name: 'x'.repeat(101) }), /name/i)
  await refused(send({ email: 'not-an-address' }), /email/i)
  await refused(send({ reason: 'Sponsorship' }), /reason/i)
  await refused(send({ message: '' }), /message/i)
  await refused(send({ message: 'x'.repeat(5001) }), /message/i)
  await refused(submit({ title: 'x'.repeat(121) }), /title/i)
  await refused(submit({ prompt: 'x'.repeat(8001) }), /prompt/i)
  await refused(submit({ category: '999' }), /category/i)
  await refused(submit({ tool: 'abc' }), /tool/i)
  await refused(submit({ email: 'nope' }), /email/i)
  assert.equal(await count('contact_messages'), 0)
  assert.equal(await count('prompt_submissions'), 0)
})

test('five messages an hour from one address, however they are sent', async () => {
  const results = await Promise.allSettled(Array.from({ length: 9 }, () => send()))
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 5)
  assert.equal(await count('contact_messages'), 5)
  await refused(send({}, '203.0.113.5', at(30)), /later/)
  await send({}, '198.51.100.9')
  await send({}, '203.0.113.5', at(61))
  assert.equal(await count('contact_messages'), 7)
})

test('five submissions an hour from one address', async () => {
  for (let i = 0; i < 5; i++) await submit()
  await refused(submit(), /later/)
  await submit({}, photo, '198.51.100.9')
  assert.equal(await count('prompt_submissions'), 6)
})

test('the image must be a JPG, PNG or WebP of at most 5 MB, judged by its content', async () => {
  await refused(submit({}, null), /image/i)
  await refused(submit({}, Buffer.from('plain text')), /JPG, PNG or WebP/)
  const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } }).gif().toBuffer()
  await refused(submit({}, gif), /JPG, PNG or WebP/)
  await refused(submit({}, Buffer.concat([photo, Buffer.alloc(5 * 1024 * 1024)])), /5 MB/)
  assert.equal(await count('prompt_submissions'), 0)
})

test('a submitted image waits in the database, re-encoded and stripped, and not in the media store', async () => {
  const before = await readdir(mediaDir).catch(() => [])
  await submit()
  const [row] = await rows<{ data: Buffer; mime_type: string }>(db.pool, 'SELECT data, mime_type FROM cms.submission_images')
  assert.equal(row.mime_type, 'image/webp')
  const meta = await sharp(row.data).metadata()
  assert.equal(meta.format, 'webp')
  assert.equal(meta.exif, undefined)
  assert.deepEqual(await readdir(mediaDir).catch(() => []), before)
})

test('approving makes one draft with the image, and drops the held copy', async () => {
  await submit({ email: 'maker@example.test' })
  const [{ id }] = await rows<{ id: number }>(db.pool, 'SELECT id FROM cms.prompt_submissions')
  const results = await Promise.allSettled([inbox.approveSubmission(id), inbox.approveSubmission(id)])
  const made = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  assert.equal(made.length, 1)

  const prompt = (await loadPrompt(made[0]))!
  assert.equal(prompt.status, 'draft')
  assert.equal(prompt.input.title, 'Window Light Portrait')
  assert.equal(prompt.input.promptText, 'A portrait by a window.')
  assert.deepEqual([prompt.input.categoryId, prompt.input.styleId, prompt.input.contentTypeId], [5, 3, 1])
  assert.deepEqual(prompt.input.tools, [{ toolId: 1, fit: 'good' }])
  assert.equal(prompt.input.examples.length, 1)
  assert.equal(prompt.input.coverMediaId, prompt.input.examples[0].mediaId)
  assert.equal(prompt.media[0].filename, 'window-light-portrait.webp')
  assert.equal(await count('submission_images'), 0)
  const [row] = await rows<{ state: string; prompt_id: number }>(db.pool, 'SELECT state, prompt_id FROM cms.prompt_submissions')
  assert.deepEqual(row, { state: 'approved', prompt_id: made[0] })
})

test('an approved chain becomes a chain draft with one step per line', async () => {
  await submit({ kind: 'chain', title: 'Two Step', prompt: 'First do this.\n\nThen do that.\n' })
  const [{ id }] = await rows<{ id: number }>(db.pool, 'SELECT id FROM cms.prompt_submissions')
  const prompt = (await loadPrompt(await inbox.approveSubmission(id)))!
  assert.equal(prompt.input.contentTypeId, 2)
  assert.deepEqual(prompt.input.steps.map((s) => [s.label, s.promptText]), [['Step 1', 'First do this.'], ['Step 2', 'Then do that.']])
})

test('rejecting drops the image, and a rejected submission cannot be approved', async () => {
  await submit()
  const [{ id }] = await rows<{ id: number }>(db.pool, 'SELECT id FROM cms.prompt_submissions')
  await inbox.rejectSubmission(id)
  assert.equal(await count('submission_images'), 0)
  await assert.rejects(inbox.approveSubmission(id))
  await inbox.deleteSubmission(id)
  assert.equal(await count('prompt_submissions'), 0)
})

test('the unread count follows what has been read, and spam does not count', async () => {
  for (let i = 0; i < 3; i++) await send()
  await submit()
  assert.deepEqual(await inbox.waitingCounts(), { messages: 3, submissions: 1 })
  const { docs } = await inbox.listMessages('new', 1)
  await inbox.setMessageState(docs[0].id, 'read')
  await inbox.setMessageState(docs[1].id, 'spam')
  assert.deepEqual(await inbox.waitingCounts(), { messages: 1, submissions: 1 })
  await inbox.deleteMessage(docs[2].id)
  assert.equal((await inbox.waitingCounts()).messages, 0)
  assert.equal((await inbox.listMessages('read', 1)).totalDocs, 1)
})

test('the scrambled address is cleared once it is a day old', async () => {
  await send({}, '203.0.113.5', at(0))
  await send({}, '203.0.113.5', at(24 * 60 + 5))
  const stored = await rows<{ ip_hash: string | null }>(db.pool, 'SELECT ip_hash FROM cms.contact_messages ORDER BY id')
  assert.equal(stored[0].ip_hash, null)
  assert.ok(stored[1].ip_hash)
})

test('a request body is read only up to its limit', async () => {
  const body = new FormData()
  body.set('message', 'x'.repeat(2000))
  const request = () => new Request('http://site/api', { method: 'POST', body })
  assert.equal(String((await readForm(request(), 10_000)).get('message')).length, 2000)
  await refused(readForm(request(), 500), /too large/)
  await refused(readForm(new Request('http://site/api', { method: 'POST', body: 'junk', headers: { 'content-type': 'text/plain' } }), 500), /could not be read/)
})

const post = (origin: string, address: string, fields: Record<string, string> = { name: 'Ada' }) => {
  const body = new FormData()
  for (const [name, value] of Object.entries(fields)) body.set(name, value)
  return new Request('http://site/api/forms/contact/', { method: 'POST', body, headers: { origin, host: 'site', 'x-forwarded-for': address } })
}

test('the endpoint refuses another site, and never repeats an internal error to the visitor', async () => {
  let ran = 0
  const receive = async () => {
    ran += 1
    throw new Error('relation "secret_table" does not exist')
  }
  assert.equal((await formRoute(post('http://elsewhere', '10.1.1.1'), 1000, receive)).status, 403)
  assert.equal(ran, 0)
  const log = console.error
  console.error = () => {}
  const failure = await formRoute(post('http://site', '10.1.1.1'), 1000, receive)
  console.error = log
  assert.equal(failure.status, 500)
  assert.doesNotMatch(await failure.text(), /secret_table/)
})

test('one address can only post so often, whatever it sends', async () => {
  const receive = async () => {}
  const statuses: number[] = []
  for (let i = 0; i < 31; i++) statuses.push((await formRoute(post('http://site', '10.2.2.2'), 1000, receive)).status)
  assert.deepEqual([statuses[29], statuses[30]], [200, 429])
  assert.equal((await formRoute(post('http://site', '10.3.3.3'), 1000, receive)).status, 200)
})
