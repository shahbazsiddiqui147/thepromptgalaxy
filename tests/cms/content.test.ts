import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import * as q from '@/lib/queries'
import { getMeta, getPrompt, listCategories, listPrompts, listTools } from '@/lib/api/v1/data'
import { seedPayload } from './fixtures'
import { createTestDatabase } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  // Extra rows the fixtures do not have: two newer published prompts for ordering and search.
  await db.pool.query(`
    INSERT INTO cms.prompts (id, title, slug, blurb, category_id, style_id, content_type_id, prompt_text, status, content_rating, published_at, created_at, updated_at)
    VALUES (20, 'Golden Hour 100% Portrait', 'golden', 'warm light', 5, 3, 1, 'g', 'published', 'general', '2026-03-01', '2026-03-01', '2026-03-01'),
           (21, 'Mature One', 'mature-one', 'golden hour in the blurb', 5, 3, 1, 'm', 'published', 'mature', '2026-03-02', '2026-03-02', '2026-03-02')`)
  process.env.DATABASE_URI = db.url
  process.env.MEDIA_BASE_URL = 'https://media.example.test'
})

after(async () => {
  await closeDb()
  await db.drop()
})

const ids = (list: { id: number }[]) => list.map((item) => item.id)

test('a prompt is loaded with everything the page shows, in order', async () => {
  const prompt = await q.getPromptBySlug('ten')
  assert.ok(prompt)
  assert.equal(prompt.category.slug, 'portrait')
  assert.equal(prompt.style.slug, 'retro')
  assert.equal(prompt.usesSteps, false)
  assert.deepEqual(prompt.tools.map((tool) => [tool.slug, tool.fit]), [['midjourney', 'great'], ['chatgpt', 'good']])
  assert.equal(prompt.cover!.url, 'https://media.example.test/cover.webp')
  assert.deepEqual(prompt.cover!.card, { url: 'https://media.example.test/cover-800x1000.webp', width: 800, height: 1000 })
  assert.equal(prompt.referenceImage!.card, null)
  assert.deepEqual(prompt.examples.map((example) => [example.image!.filename, example.note]), [['example.webp', 'first']])
  assert.deepEqual(prompt.faqs.map((faq) => faq.question), ['q1', 'q2'])
  assert.deepEqual(prompt.relatedIds, [11])
  assert.equal(prompt.verifiedByName, 'Admin')
})

test('a chain carries its steps', async () => {
  const chain = await q.getPromptBySlug('eleven')
  assert.ok(chain)
  assert.equal(chain.usesSteps, true)
  assert.deepEqual(chain.steps.map((step) => [step.label, step.promptText, step.image?.filename ?? null]), [
    ['Base', 'step one', 'example.webp'],
    ['Relight', 'step two', null],
  ])
  assert.deepEqual(ids(await q.getChainPrompts()), [11])
})

test('drafts never reach the public queries', async () => {
  assert.equal(await q.getPromptBySlug('twelve'), null)
  assert.deepEqual(ids(await q.getPublishedPrompts()).sort(), [10, 11, 20, 21])
  assert.deepEqual(await q.getPromptsByIds([12, 13]), [])
  assert.equal((await q.getLibraryStats()).promptCount, 4)
  assert.equal(await q.getPromptById(12), null)
})

test('newest first, filtered by category, style or tool', async () => {
  assert.deepEqual(ids(await q.getRecentPrompts(2)), [21, 20])
  assert.deepEqual(ids(await q.getPromptsBySubject(5)).slice(0, 2), [21, 20])
  assert.deepEqual(ids(await q.getPromptsByArtStyle(3)).slice(0, 2), [21, 20])
  assert.deepEqual(ids(await q.getPromptsByTool(2)), [10])
  assert.equal(await q.countPublishedPrompts('tools.tool', 1), 2)
  assert.equal(await q.countPublishedPrompts('subject', 5), 4)
  assert.equal(await q.countPublishedPrompts('artStyle', 999), 0)
})

test('search wants every word in the title, or every word in the blurb', async () => {
  assert.deepEqual(ids(await q.searchPrompts('HOUR golden')), [21, 20])
  assert.deepEqual(ids(await q.searchPrompts('golden portrait')), [20])
  assert.deepEqual(ids(await q.searchPrompts('golden warm')), [])
  assert.deepEqual(ids(await q.searchPrompts('100%')), [20])
  assert.deepEqual(ids(await q.searchPrompts('1__%')), [])
})

test('saves are counted per prompt', async () => {
  assert.equal(await q.getSavedCount(10), 1)
  assert.equal(await q.getSavedCount(20), 0)
  assert.deepEqual(await q.getSaveCountMap(), { 10: 1, 11: 1 })
})

test('settings come back, with defaults when there is no row', async () => {
  assert.equal((await q.getAdSettings()).enabled, false)
  assert.equal((await q.getAdSettings()).leaderboardCode, '<b>ad</b>')
  assert.equal((await q.getSiteSettings()).favicon, null)
  await db.pool.query('DELETE FROM cms.ad_settings')
  assert.deepEqual(await q.getAdSettings(), { enabled: false, leaderboardCode: null, inContentCode: null, sidebarCode: null })
})

test('taxonomies are ordered and inactive tools are hidden', async () => {
  assert.deepEqual((await q.getTools()).map((tool) => tool.slug), ['chatgpt', 'midjourney'])
  await db.pool.query('UPDATE cms.tools SET active = false WHERE id = 2')
  assert.deepEqual((await q.getTools()).map((tool) => tool.slug), ['chatgpt'])
  assert.equal((await q.getToolBySlug('midjourney'))?.id, 2)
  // A prompt keeps listing a tool that was switched off later.
  assert.equal((await q.getPromptById(10))!.tools.length, 2)
  await db.pool.query('UPDATE cms.tools SET active = true WHERE id = 2')
  assert.deepEqual((await q.getSubjectsWithCounts()).map((item) => [item.slug, item.promptCount]), [['portrait', 4]])
})

test('the sitemap data lists published prompts with their paths', async () => {
  const data = await q.getSiteIndexData()
  // Ten and eleven share a creation time, so only the two newer ones have a fixed order.
  assert.deepEqual(data.prompts.map((prompt) => prompt.slug).slice(0, 2), ['mature-one', 'golden'])
  assert.equal(data.prompts.length, 4)
  const ten = data.prompts.find((prompt) => prompt.slug === 'ten')!
  assert.deepEqual(
    [ten.subjectSlug, ten.styleSlug, ten.toolSlugs, ten.summary, ten.isChain],
    ['portrait', 'retro', ['midjourney', 'chatgpt'], 'quick', false],
  )
})

test('the API filters by rating, pages with a cursor and hides drafts', async () => {
  const query = { maxRating: 'general' as const, sort: 'newest' as const, limit: 1 }
  const first = await listPrompts(query)
  assert.deepEqual(ids(first.data), [20])
  const second = await listPrompts({ ...query, cursor: first.nextCursor! })
  assert.deepEqual(ids(second.data), [10])
  assert.equal(second.nextCursor, null)
  assert.deepEqual(ids((await listPrompts({ ...query, limit: 20, maxRating: 'teen' })).data), [20, 11, 10])
  assert.deepEqual(ids((await listPrompts({ ...query, limit: 20, reference: 'true' })).data), [10])
  assert.deepEqual(ids((await listPrompts({ ...query, limit: 20, tool: 2 })).data), [10])
  assert.equal((await getMeta('general')).counts.prompts, 2)
  assert.deepEqual((await listCategories('teen')).map((item) => item.promptCount), [3])
  assert.deepEqual((await listTools('general')).map((tool) => [tool.slug, tool.promptCount]), [['chatgpt', 1], ['midjourney', 1]])
  assert.equal((await getPrompt('10', 'general')).promptText, 'text ten')
  for (const hidden of ['12', '21', '999', 'abc']) await assert.rejects(getPrompt(hidden, 'teen'), /not found/i)
})
