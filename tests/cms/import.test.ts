import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { importPrompt, planImport } from '@/lib/admin/import'
import { seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'
import { mediaInputs } from './media-inputs'

let db: Awaited<ReturnType<typeof createTestDatabase>>
let folder: string
let png: Buffer

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
  folder = await mkdtemp(path.join(tmpdir(), 'tpg-import-test-'))
  process.env.MEDIA_DIR = folder
  delete process.env.R2_ENDPOINT
  png = (await mediaInputs())[1].data
})

after(async () => {
  await closeDb()
  await db.drop()
  await rm(folder, { recursive: true, force: true })
})

const prompt = (title: string, slug: string, over: Record<string, unknown> = {}) => ({
  title, slug, category: 'Summer', style: 'Retro', blurb: 'b', referenceNote: 'your face', promptText: 'p',
  quickAnswer: 'q', faqs: [{ question: 'why', answer: 'because' }], metaTitle: `${title} prompt`, ...over,
})

const manifest = (prompts: unknown[], over: Record<string, unknown> = {}) =>
  JSON.stringify({
    defaults: { tool: 'chatgpt', toolFit: 'good', contentType: 'single', contentRating: 'general', status: 'draft' },
    subjects: [{ name: 'Summer', slug: 'summer', description: 'Sun' }],
    artStyles: [{ name: 'Haze', slug: 'haze', colorHex: '#aabbcc', sortOrder: 9, wordChoiceGuide: { helps: [{ word: 'warm' }], hurts: [{ word: 'cold' }] } }],
    prompts,
    ...over,
  })

const batch = manifest([
  prompt('Beach Day', 'beach-day', { style: 'Haze', referenceImage: 'female-9' }),
  prompt('Pool Side', 'pool-side', { referenceImage: 'female-9' }),
  prompt('No Picture Yet', 'no-picture-yet'),
])
const files = ['beach-day.png', 'beach-day-cover.jpg', 'pool-side.png', 'female-9.png', 'notes.txt']
const pick = (...names: string[]) => names.map((name) => ({ name, data: png }))

test('the preview says what would happen and writes nothing', async () => {
  const plan = await planImport(batch, files, { onlyWithImages: false })
  assert.deepEqual(plan.errors, [])
  assert.deepEqual(plan.newSubjects, ['Summer'])
  assert.deepEqual(plan.newStyles, ['Haze'])
  assert.deepEqual(plan.items.map((item) => [item.slug, item.action, item.image, item.cover, item.reference?.file ?? null]), [
    ['beach-day', 'create', 'beach-day.png', 'beach-day-cover.jpg', 'female-9.png'],
    ['pool-side', 'create', 'pool-side.png', null, 'female-9.png'],
    ['no-picture-yet', 'create', null, null, null],
  ])
  assert.deepEqual(plan.unmatched, ['notes.txt'])
  assert.deepEqual(plan.withoutImage, ['no-picture-yet'])
  assert.equal((await rows(db.pool, 'SELECT 1 FROM cms.prompts WHERE slug = $1', ['beach-day'])).length, 0)

  const only = await planImport(batch, files, { onlyWithImages: true })
  assert.deepEqual(only.items.map((item) => item.slug), ['beach-day', 'pool-side'])
})

test('the preview reports mistakes', async () => {
  const bad = manifest([
    prompt('Beach Day', 'wrong-slug'),
    prompt('Twin', 'twin', { category: 'Nowhere', blurb: '' }),
    prompt('Twin', 'twin', { referenceImage: 'missing-face' }),
  ])
  const { errors } = await planImport(bad, ['twin.png', 'twin.jpg'], { onlyWithImages: false })
  const all = errors.join('\n')
  assert.match(all, /wrong-slug.*beach-day/s)
  assert.match(all, /Nowhere/)
  assert.match(all, /blurb/i)
  assert.match(all, /twin.*twice|twice.*twin/i)
  assert.match(all, /missing-face/)
  assert.match(all, /two files/i)
  assert.match((await planImport('not json', [], { onlyWithImages: false })).errors[0], /JSON/)
  assert.match((await planImport(manifest([], { defaults: { tool: 'nope', contentType: 'single' } }), [], { onlyWithImages: false })).errors.join(), /nope/)
})

test('a prompt arrives as a draft with its image, card crop and face', async () => {
  const done = await importPrompt(batch, 'beach-day', pick('beach-day.png', 'beach-day-cover.jpg', 'female-9.png'))
  assert.equal(done.action, 'created')
  const [row] = await rows<Record<string, unknown>>(
    db.pool,
    `SELECT p.status, p.published_at, p.reference_required, p.seo_title, p.content_rating, c.name AS category, s.name AS style,
            cover.filename AS cover, face.filename AS face, face.alt AS face_alt, example.filename AS example, example.alt AS example_alt
       FROM cms.prompts p
       JOIN cms.categories c ON c.id = p.category_id JOIN cms.styles s ON s.id = p.style_id
       JOIN cms.media cover ON cover.id = p.cover_media_id JOIN cms.media face ON face.id = p.reference_media_id
       JOIN cms.prompt_examples pe ON pe.prompt_id = p.id JOIN cms.media example ON example.id = pe.media_id
      WHERE p.slug = 'beach-day'`,
  )
  assert.deepEqual(row, {
    status: 'draft', published_at: null, reference_required: true, seo_title: 'Beach Day prompt', content_rating: 'general',
    category: 'Summer', style: 'Haze', cover: 'beach-day-cover.webp', face: 'sample-face-female-9.webp',
    face_alt: 'AI-generated sample face (fictional person)', example: 'beach-day.webp', example_alt: 'Beach Day: example result',
  })
  const [style] = await rows<{ word_guide: unknown }>(db.pool, `SELECT word_guide FROM cms.styles WHERE name = 'Haze'`)
  assert.deepEqual(style.word_guide, { helps: ['warm'], hurts: ['cold'] })
})

test('the same face is stored once, and a second run changes nothing', async () => {
  await importPrompt(batch, 'pool-side', pick('pool-side.png', 'female-9.png'))
  assert.equal((await rows(db.pool, `SELECT 1 FROM cms.media WHERE filename LIKE 'sample-face-female-9%'`)).length, 1)
  assert.equal((await importPrompt(batch, 'beach-day', pick('beach-day.png'))).action, 'skipped')
  assert.equal((await rows(db.pool, `SELECT 1 FROM cms.prompts WHERE slug LIKE 'beach-day%'`)).length, 1)
  assert.deepEqual((await planImport(batch, files, { onlyWithImages: true })).items.map((item) => item.action), ['skip', 'skip'])
})

test('a draft that was waiting for its picture receives it, a published one is left alone', async () => {
  await importPrompt(batch, 'no-picture-yet', [])
  const [plan] = (await planImport(batch, ['no-picture-yet.png'], { onlyWithImages: true })).items
  assert.equal(plan.action, 'attach')
  assert.equal((await importPrompt(batch, 'no-picture-yet', pick('no-picture-yet.png'))).action, 'attached')
  const [row] = await rows<{ cover_media_id: number; prompt_text: string }>(db.pool, `SELECT cover_media_id, prompt_text FROM cms.prompts WHERE slug = 'no-picture-yet'`)
  assert.ok(row.cover_media_id)
  assert.equal(row.prompt_text, 'p')

  // Fixture prompt 11 is published and has a cover already: never touched.
  const published = manifest([prompt('Eleven', 'eleven')])
  assert.equal((await planImport(published, ['eleven.png'], { onlyWithImages: false })).items[0].action, 'skip')
})

test('a slug that is not in the manifest, or a manifest with mistakes, imports nothing', async () => {
  await assert.rejects(importPrompt(batch, 'nothing', []), /not in the manifest/)
  await assert.rejects(importPrompt(manifest([prompt('X', 'x', { category: 'Nowhere' })]), 'x', []), /Nowhere/)
})
