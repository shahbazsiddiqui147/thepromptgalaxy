import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { AdminError } from '@/lib/admin/errors'
import * as admin from '@/lib/admin/guides'
import { deletePrompt, savePrompt, emptyInput } from '@/lib/admin/prompts'
import { sanitizeRichText } from '@/lib/admin/sanitize'
import * as taxonomy from '@/lib/admin/taxonomy'
import * as guides from '@/lib/guides'
import { deleteMedia } from '@/lib/media/library'
import { seedPayload } from './fixtures'
import { createTestDatabase } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>
let authorId: number

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  // 30 is in another category and style from the fixtures' prompts 10 and 11.
  await db.pool.query(`
    INSERT INTO cms.categories (id, name, slug) VALUES (50, 'Retro Things', 'retro-things');
    INSERT INTO cms.styles (id, name, slug) VALUES (30, 'Cinema', 'cinema');
    INSERT INTO cms.prompts (id, title, slug, blurb, category_id, style_id, content_type_id, prompt_text, status, published_at)
    VALUES (30, 'Elsewhere', 'elsewhere', 'blurb', 50, 30, 1, 'text', 'published', '2026-03-01')`)
  process.env.DATABASE_URI = db.url
  process.env.MEDIA_BASE_URL = 'https://media.example.test'
  authorId = await admin.saveAuthor(null, { name: 'Test Writer', bio: 'Writes guides.', avatarMediaId: null })
})

after(async () => {
  await closeDb()
  await db.drop()
})

const form = (over: Partial<admin.GuideInput> = {}): admin.GuideInput => ({
  ...admin.emptyGuide(),
  title: 'How to Keep a Face',
  summary: 'What to change when the face drifts.',
  coverMediaId: 1,
  authorId,
  blocks: [{ kind: 'text', html: '<h2>Start</h2><p>Words.</p>' }],
  ...over,
})

test('the author gets an address from their name', async () => {
  const [author] = await admin.listAuthors()
  assert.deepEqual([author.name, author.slug, author.bio, author.guideCount], ['Test Writer', 'test-writer', 'Writes guides.', 0])
})

test('a draft needs only a title and is not public', async () => {
  const saved = await admin.saveGuide(null, { ...admin.emptyGuide(), title: 'Only a title' }, 'draft')
  assert.equal(saved.status, 'draft')
  assert.equal(saved.slug, 'only-a-title')
  assert.equal(await guides.getGuideBySlug('only-a-title'), null)
  assert.ok(await guides.findGuideForPreview(saved.id))
  await admin.deleteGuide(saved.id)
})

test('publishing is refused until the guide is complete', async () => {
  const cases: [Partial<admin.GuideInput>, RegExp][] = [
    [{ title: '' }, /Title/],
    [{ summary: '' }, /summary/i],
    [{ coverMediaId: null }, /cover/i],
    [{ authorId: null }, /author/i],
    [{ blocks: [] }, /body/i],
    [{ blocks: [{ kind: 'image', mediaId: null, media2Id: null, caption: 'x', caption2: '' }] }, /image/i],
    [{ blocks: [{ kind: 'prompt', promptId: null }] }, /prompt/i],
    [{ blocks: [{ kind: 'table', text: 'only one line' }] }, /table/i],
    [{ faqs: [{ question: 'Why?', answer: '' }] }, /FAQ/],
    [{ testedOn: '31/12/2026' }, /date/i],
  ]
  for (const [over, message] of cases) {
    await assert.rejects(admin.saveGuide(null, form(over), 'publish'), (error) => error instanceof AdminError && message.test(error.message), JSON.stringify(over))
  }
  assert.deepEqual(await guides.listPublishedGuides(), [])
})

let faceGuide: number

test('a published guide is read back in order, with what it embeds', async () => {
  const saved = await admin.saveGuide(
    null,
    form({
      testedOn: '2026-12-20',
      blocks: [
        { kind: 'text', html: '<h2>Start</h2><p onclick="x()">Words.</p>' },
        { kind: 'image', mediaId: 2, media2Id: 3, caption: 'Before', caption2: 'After' },
        { kind: 'prompt', promptId: 10 },
        { kind: 'table', text: 'Tool | Keeps the face\n| ChatGPT | usually |\n\nOther|sometimes' },
        { kind: 'text', html: '<p><br></p>' },
        // A draft prompt stays out of the public page until it is published.
        { kind: 'prompt', promptId: 12 },
      ],
      faqs: [{ question: 'Why?', answer: 'Because.' }, { question: '', answer: '' }],
    }),
    'publish',
  )
  faceGuide = saved.id
  assert.deepEqual([saved.slug, saved.status], ['how-to-keep-a-face', 'published'])

  const guide = await guides.getGuideBySlug('how-to-keep-a-face')
  assert.ok(guide)
  assert.equal(guide.author!.name, 'Test Writer')
  assert.equal(guide.testedOn, '2026-12-20')
  assert.equal(guide.cover!.url, 'https://media.example.test/cover.webp')
  assert.deepEqual(guide.blocks.map((block) => block.kind), ['text', 'image', 'prompt', 'table'])
  const [text, image, prompt, table] = guide.blocks
  assert.equal(text.kind === 'text' && text.html, '<h2>Start</h2><p>Words.</p>')
  assert.deepEqual(image.kind === 'image' && image.images.map((item) => [item.media.filename, item.caption]), [['example.webp', 'Before'], ['face.webp', 'After']])
  assert.equal(prompt.kind === 'prompt' && prompt.prompt.slug, 'ten')
  assert.deepEqual(table.kind === 'table' && table.rows, [['Tool', 'Keeps the face'], ['ChatGPT', 'usually'], ['Other', 'sometimes']])
  assert.deepEqual(guide.faqs, [{ question: 'Why?', answer: 'Because.' }])

  // The editor gets everything back, the draft prompt included, and saving it again changes nothing.
  const loaded = await admin.loadGuide(saved.id)
  assert.deepEqual(loaded!.input.blocks.map((block) => block.kind), ['text', 'image', 'prompt', 'table', 'prompt'])
  assert.deepEqual(loaded!.prompts.map((item) => [item.id, item.status]).sort(), [[10, 'published'], [12, 'draft']])
  await admin.saveGuide(saved.id, loaded!.input, 'draft')
  assert.deepEqual((await admin.loadGuide(saved.id))!.input, loaded!.input)
})

test('the address never changes once published, and unpublishing takes the page down', async () => {
  const loaded = (await admin.loadGuide(faceGuide))!
  const renamed = await admin.saveGuide(faceGuide, { ...loaded.input, title: 'A New Title' }, 'draft')
  assert.deepEqual([renamed.slug, renamed.status], ['how-to-keep-a-face', 'published'])

  await admin.saveGuide(faceGuide, loaded.input, 'unpublish')
  assert.equal(await guides.getGuideBySlug('how-to-keep-a-face'), null)
  assert.equal((await admin.saveGuide(faceGuide, loaded.input, 'publish')).slug, 'how-to-keep-a-face')
})

test('related guides are the published ones, in the chosen order', async () => {
  const other = await admin.saveGuide(null, form({ title: 'Other Guide', blocks: [{ kind: 'prompt', promptId: 30 }] }), 'publish')
  const draft = await admin.saveGuide(null, form({ title: 'Unfinished Guide' }), 'draft')
  const loaded = (await admin.loadGuide(faceGuide))!
  await admin.saveGuide(faceGuide, { ...loaded.input, relatedIds: [draft.id, other.id, faceGuide, 999] }, 'draft')

  assert.deepEqual((await guides.getGuideBySlug('how-to-keep-a-face'))!.related.map((guide) => guide.slug), ['other-guide'])
  assert.deepEqual((await admin.loadGuide(faceGuide))!.related.map((item) => item.title), ['Unfinished Guide', 'Other Guide'])
})

test('prompt, category and style pages find the guides that show their prompts', async () => {
  const slugs = (list: { slug: string }[]) => list.map((guide) => guide.slug)
  // Prompt 10 is embedded in the first guide. Prompt 11 shares its style only. 30 is only in the second.
  assert.deepEqual(slugs(await guides.guidesForPrompt(10, 3)), ['how-to-keep-a-face'])
  assert.deepEqual(slugs(await guides.guidesForPrompt(11, 3)), ['how-to-keep-a-face'])
  assert.deepEqual(slugs(await guides.guidesForPrompt(30, 30)), ['other-guide'])
  assert.deepEqual(slugs(await guides.guidesShowing({ categoryId: 5 })), ['how-to-keep-a-face'])
  assert.deepEqual(slugs(await guides.guidesShowing({ styleId: 30 })), ['other-guide'])
  assert.deepEqual(slugs(await guides.guidesShowing({ categoryId: 50, styleId: 3 })), [])
})

test("an author's page lists their published guides only", async () => {
  const author = await guides.getAuthorBySlug('test-writer')
  assert.equal(author!.bio, 'Writes guides.')
  assert.deepEqual(author!.guides.map((guide) => guide.slug).sort(), ['how-to-keep-a-face', 'other-guide'])
  await assert.rejects(admin.deleteAuthor(authorId), AdminError)
  // The address stays once a page lives there.
  await admin.saveAuthor(authorId, { name: 'Renamed Writer', bio: '', avatarMediaId: null })
  assert.equal((await admin.listAuthors())[0].slug, 'test-writer')
})

test('images and prompts that a guide shows cannot be deleted from under it', async () => {
  for (const id of [1, 2, 3]) await assert.rejects(deleteMedia(id), (error) => error instanceof AdminError && /guide/.test(error.message), `media ${id}`)
  await assert.rejects(deletePrompt(30), (error) => error instanceof AdminError && /guide “Other Guide”/.test(error.message))
})

test('a category cannot take an address the site already uses', async () => {
  for (const name of ['Guides', 'Authors', 'About']) {
    const id = await taxonomy.save('subjects', null, { name })
    const saved = await taxonomy.get('subjects', id)
    assert.equal(saved!.slug, `${name.toLowerCase()}-2`, name)
  }
  // A prompt may be called anything: its address sits under its category and style.
  const prompt = await savePrompt(null, { ...emptyInput(), title: 'Guides', blurb: 'b', categoryId: 5, styleId: 3, contentTypeId: 1, tools: [{ toolId: 1, fit: 'good' }] }, 'draft')
  assert.equal(prompt.slug, 'guides')
})

test('before the guide tables exist the public site simply has no guides', async () => {
  const bare = await createTestDatabase()
  const before = process.env.DATABASE_URI
  try {
    await closeDb()
    process.env.DATABASE_URI = bare.url
    assert.equal(await guides.hasPublishedGuides(), false)
    assert.deepEqual(await guides.listPublishedGuides(), [])
    assert.deepEqual(await guides.getGuideIndex(), [])
    assert.deepEqual(await guides.guidesForPrompt(1, 1), [])
    assert.equal(await guides.getGuideBySlug('x'), null)
    assert.equal(await guides.getAuthorBySlug('x'), null)
  } finally {
    await closeDb()
    process.env.DATABASE_URI = before
    await bare.drop()
  }
})

test("links to the site's own pages are followed and keep their slash; others are not followed", () => {
  const clean = sanitizeRichText(
    '<p><a href="/tool/chatgpt">a</a> <a href="https://thepromptgalaxy.com/guides/x">b</a> <a href="/search/?q=a#top">c</a> <a href="https://example.com/x" target="_blank">d</a> <a href="//evil.example">e</a></p>',
  )
  assert.equal(
    clean,
    '<p><a href="/tool/chatgpt/">a</a> <a href="https://thepromptgalaxy.com/guides/x/">b</a> <a href="/search/?q=a#top">c</a> <a href="https://example.com/x" target="_blank" rel="noopener noreferrer nofollow">d</a> <a rel="noopener noreferrer nofollow">e</a></p>',
  )
})
