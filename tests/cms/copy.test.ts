import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { copyFromPayload } from '../../src/db/copy'
import { migrateCms } from '../../src/db/migrate'
import { verifyPassword } from '../../src/lib/auth/password'
import { ADMIN_PASSWORD, AT, CUSTOMER_PASSWORD, LATER, seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

type Db = Awaited<ReturnType<typeof createTestDatabase>>
const fresh = async () => {
  const db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  return db
}
const iso = (value: unknown) => (value as Date).toISOString()

describe('copy', () => {
  let db: Db
  before(async () => {
    db = await fresh()
    await copyFromPayload(db.pool)
  })
  after(async () => db.drop())

  test('keeps ids, slugs, statuses and millisecond timestamps', async () => {
    const found = await rows(db.pool, 'SELECT id, slug, status, content_rating, published_at FROM cms.prompts ORDER BY id')
    assert.deepEqual(found.map((r) => [r.id, r.slug, r.status, r.content_rating]), [
      [10, 'ten', 'published', 'general'], [11, 'eleven', 'published', 'teen'],
      [12, 'twelve', 'draft', 'general'], [13, 'thirteen', 'draft', 'general'],
    ])
    assert.equal(iso(found[0].published_at), '2026-01-15T10:20:30.123Z')
  })

  test('keeps every field and relation of a published prompt', async () => {
    const [p] = await rows(db.pool, 'SELECT * FROM cms.prompts WHERE id = 10')
    assert.deepEqual(
      [p.title, p.blurb, p.category_id, p.style_id, p.content_type_id, p.cover_media_id, p.reference_required,
        p.reference_note, p.reference_media_id, p.prompt_text, p.quick_answer, p.seo_title, p.verified_by, p.article_html],
      ['Ten', 'blurb ten', 5, 3, 1, 1, true, 'Face only', 3, 'text ten', 'quick', 'Ten SEO', 1, null])
    assert.deepEqual(await rows(db.pool, 'SELECT tool_id, fit, position FROM cms.prompt_tools WHERE prompt_id = 10 ORDER BY position'),
      [{ tool_id: 2, fit: 'great', position: 1 }, { tool_id: 1, fit: 'good', position: 2 }])
    assert.deepEqual(await rows(db.pool, 'SELECT question, answer FROM cms.prompt_faqs WHERE prompt_id = 10 ORDER BY position'),
      [{ question: 'q1', answer: 'a1' }, { question: 'q2', answer: 'a2' }])
    assert.deepEqual(await rows(db.pool, 'SELECT media_id, note FROM cms.prompt_examples WHERE prompt_id = 10'), [{ media_id: 2, note: 'first' }])
    assert.deepEqual(await rows(db.pool, 'SELECT related_prompt_id FROM cms.prompt_related WHERE prompt_id = 10'), [{ related_prompt_id: 11 }])
    assert.deepEqual(await rows(db.pool, 'SELECT label, prompt_text, example_media_id FROM cms.prompt_steps WHERE prompt_id = 11 ORDER BY position'),
      [{ label: 'Base', prompt_text: 'step one', example_media_id: 2 }, { label: 'Relight', prompt_text: 'step two', example_media_id: null }])
  })

  test('takes a draft from its latest version, not the stale main row', async () => {
    const [p] = await rows(db.pool, 'SELECT title, blurb, prompt_text, status, updated_at FROM cms.prompts WHERE id = 12')
    assert.deepEqual([p.title, p.blurb, p.prompt_text, p.status], ['Twelve new', 'new blurb', 'new text', 'draft'])
    assert.equal(iso(p.updated_at), new Date(LATER).toISOString())
    assert.deepEqual(await rows(db.pool, 'SELECT tool_id, fit FROM cms.prompt_tools WHERE prompt_id = 12'), [{ tool_id: 2, fit: 'great' }])
    assert.deepEqual(await rows(db.pool, 'SELECT question FROM cms.prompt_faqs WHERE prompt_id = 12'), [{ question: 'new q' }])
    assert.deepEqual(await rows(db.pool, 'SELECT related_prompt_id FROM cms.prompt_related WHERE prompt_id = 12'), [{ related_prompt_id: 10 }])
  })

  test('keeps media filenames, taxonomy, settings and saved prompts', async () => {
    const [cover] = await rows(db.pool, 'SELECT filename, thumb_filename, card_filename, card_width FROM cms.media WHERE id = 1')
    assert.deepEqual(cover, { filename: 'cover.webp', thumb_filename: 'cover-400x500.webp', card_filename: 'cover-800x1000.webp', card_width: 800 })
    assert.deepEqual(await rows(db.pool, 'SELECT id, slug, icon_media_id, sort_order FROM cms.categories'), [{ id: 5, slug: 'portrait', icon_media_id: 2, sort_order: 2 }])
    assert.deepEqual((await rows(db.pool, 'SELECT word_guide FROM cms.styles'))[0].word_guide, { helps: ['flash', 'grain'], hurts: ['hdr'] })
    assert.deepEqual(await rows(db.pool, 'SELECT customer_id, prompt_id FROM cms.saved_prompts ORDER BY position'),
      [{ customer_id: 7, prompt_id: 11 }, { customer_id: 7, prompt_id: 10 }])
    assert.deepEqual(await rows(db.pool, 'SELECT logo_media_id, favicon_media_id FROM cms.site_settings'), [{ logo_media_id: 3, favicon_media_id: null }])
    assert.deepEqual(await rows(db.pool, 'SELECT enabled, leaderboard_code FROM cms.ad_settings'), [{ enabled: false, leaderboard_code: '<b>ad</b>' }])
    assert.equal((await rows(db.pool, 'SELECT 1 FROM cms.customer_sessions')).length, 0)
  })

  test('admin and customer passwords still work', async () => {
    const [admin] = await rows<{ password_hash: string }>(db.pool, 'SELECT password_hash FROM cms.users WHERE id = 1')
    const [customer] = await rows<{ password_hash: string }>(db.pool, 'SELECT password_hash FROM cms.customers WHERE id = 7')
    assert.equal(await verifyPassword(ADMIN_PASSWORD, admin.password_hash), true)
    assert.equal(await verifyPassword(CUSTOMER_PASSWORD, customer.password_hash), true)
  })

  test('new ids carry on after the ids Payload ever handed out', async () => {
    const [prompt] = await rows<{ id: number }>(db.pool, `INSERT INTO cms.prompts (title) VALUES ('next') RETURNING id`)
    const [image] = await rows<{ id: number }>(db.pool, `INSERT INTO cms.media (filename, alt) VALUES ('next.webp', 'a') RETURNING id`)
    const [category] = await rows<{ id: number }>(db.pool, `INSERT INTO cms.categories (name, slug) VALUES ('n', 'n') RETURNING id`)
    assert.deepEqual([prompt.id, image.id, category.id], [41, 10, 6])
  })

  test('refuses to run twice', async () => {
    await assert.rejects(copyFromPayload(db.pool), /already hold data/)
  })
})

describe('copy stops, and copies nothing, when', () => {
  const cases: [string, string, RegExp][] = [
    ['an article has a body', `UPDATE prompts SET article_body = '{"root":{"children":[{"type":"paragraph","children":[{"type":"text","text":"hi"}]}]}}' WHERE id = 10`, /prompts 10 have an article body/],
    ['a published prompt has a newer unpublished draft', `UPDATE _prompts_v SET version__status = 'draft' WHERE id = 100`, /prompts 10 have unpublished changes/],
    ['a published prompt is missing something', `UPDATE prompts SET art_style_id = NULL WHERE id = 11`, /published prompts 11 are missing/],
    ['a content type flag is out of step', `UPDATE prompts SET content_type_uses_steps = true WHERE id = 10`, /prompts 10 disagree with their content type/],
    ['an image has no file name', `UPDATE media SET filename = NULL WHERE id = 2`, /media 2 have no file name/],
    ['a prompt lists a deleted tool', `UPDATE prompts_tools SET tool_id = NULL WHERE id = 't3'`, /prompts 11 list a tool that no longer exists/],
    ['an account has no password hash', `UPDATE customers SET hash = NULL`, /customers 7 have no password/],
  ]
  for (const [name, breakIt, message] of cases) {
    test(name, async () => {
      const db = await fresh()
      try {
        await db.pool.query(breakIt)
        await assert.rejects(copyFromPayload(db.pool), message)
        for (const table of ['media', 'categories', 'prompts', 'users', 'customers']) {
          assert.equal((await rows(db.pool, `SELECT 1 FROM cms.${table}`)).length, 0, table)
        }
      } finally {
        await db.drop()
      }
    })
  }
})
