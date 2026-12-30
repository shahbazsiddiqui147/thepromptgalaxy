import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { AdminError } from '@/lib/admin/errors'
import * as people from '@/lib/admin/people'
import * as promptAdmin from '@/lib/admin/prompts'
import { sanitizeRichText } from '@/lib/admin/sanitize'
import * as settings from '@/lib/admin/settings'
import * as taxonomy from '@/lib/admin/taxonomy'
import * as auth from '@/lib/admin/auth'
import { findForPreview } from '@/lib/content/prompts'
import * as q from '@/lib/queries'
import { ADMIN_PASSWORD, seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
})

after(async () => {
  await closeDb()
  await db.drop()
})

const form = (over: Partial<promptAdmin.PromptInput> = {}): promptAdmin.PromptInput => ({
  ...promptAdmin.emptyInput(),
  title: 'Neon Night Portrait',
  blurb: 'A blurb',
  categoryId: 5,
  styleId: 3,
  contentTypeId: 1,
  tools: [{ toolId: 1, fit: 'great' }],
  promptText: 'the prompt',
  ...over,
})

test('article HTML keeps formatting and loses anything that can run', () => {
  const clean = sanitizeRichText(
    '<h2 onclick="x()">Title</h2><p><b>bold</b> <i>soft</i> <a href="javascript:alert(1)">bad</a> <a href="https://example.com" target="x">good</a></p><script>alert(1)</script><iframe src="//evil"></iframe><img src=x onerror=alert(1)><ul><li>one</li></ul>',
  )
  assert.match(clean, /<h2>Title<\/h2>/)
  assert.match(clean, /<strong>bold<\/strong> <em>soft<\/em>/)
  assert.match(clean, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer nofollow">good<\/a>/)
  assert.match(clean, /<ul><li>one<\/li><\/ul>/)
  assert.doesNotMatch(clean, /script|iframe|onclick|onerror|javascript:|<img|alert/)
  assert.equal(sanitizeRichText('<p><br></p>'), '')
  assert.equal(sanitizeRichText('<div>a</div><div>b</div>'), '<p>a</p><p>b</p>')
})

test('a new draft needs only the basics and gets a slug from its title', async () => {
  const saved = await promptAdmin.savePrompt(null, form(), 'draft')
  assert.equal(saved.status, 'draft')
  assert.equal(saved.slug, 'neon-night-portrait')
  const again = await promptAdmin.savePrompt(null, form(), 'draft')
  assert.equal(again.slug, 'neon-night-portrait-2')
  await assert.rejects(promptAdmin.savePrompt(null, form({ title: '' }), 'draft'), /Title/)
  await assert.rejects(promptAdmin.savePrompt(null, form({ blurb: '' }), 'draft'), /Blurb/)
  await assert.rejects(promptAdmin.savePrompt(null, form({ tools: [] }), 'draft'), /tool/)
  await assert.rejects(promptAdmin.savePrompt(null, form({ categoryId: null }), 'draft'), /subject/i)
})

test('publishing stamps the date once and freezes the slug', async () => {
  const draft = await promptAdmin.savePrompt(null, form({ title: 'Before Publishing' }), 'draft')
  const renamed = await promptAdmin.savePrompt(draft.id, form({ title: 'Renamed While Draft' }), 'draft')
  assert.equal(renamed.slug, 'renamed-while-draft')

  const live = await promptAdmin.savePrompt(draft.id, form({ title: 'Renamed While Draft' }), 'publish', new Date('2026-05-01T00:00:00Z'))
  assert.equal(live.status, 'published')
  assert.ok(await q.getPromptBySlug('renamed-while-draft'))

  const later = await promptAdmin.savePrompt(draft.id, form({ title: 'A Different Name' }), 'draft')
  assert.equal(later.status, 'published', 'saving a live prompt keeps it live')
  assert.equal(later.slug, 'renamed-while-draft')

  await promptAdmin.savePrompt(draft.id, form({ title: 'A Different Name' }), 'unpublish')
  assert.equal(await q.getPromptBySlug('renamed-while-draft'), null)
  const back = await promptAdmin.savePrompt(draft.id, form({ title: 'Yet Another' }), 'publish', new Date('2026-09-09T00:00:00Z'))
  assert.equal(back.slug, 'renamed-while-draft')
  const [row] = await rows<{ published_at: Date }>(db.pool, 'SELECT published_at FROM cms.prompts WHERE id = $1', [draft.id])
  assert.equal(row.published_at.toISOString(), '2026-05-01T00:00:00.000Z')
})

test('a live prompt cannot be saved half-filled', async () => {
  const live = await promptAdmin.savePrompt(null, form({ title: 'Stays Whole' }), 'publish')
  await assert.rejects(promptAdmin.savePrompt(live.id, form({ title: 'Stays Whole', faqs: [{ question: 'why', answer: '' }] }), 'draft'), /FAQ/)
  await assert.rejects(promptAdmin.savePrompt(live.id, form({ title: 'Stays Whole', examples: [{ mediaId: null, note: 'n' }] }), 'draft'), /image/)
  await assert.rejects(promptAdmin.savePrompt(null, form({ title: 'Chain', contentTypeId: 2, steps: [] }), 'publish'), /step/)
  await assert.rejects(
    promptAdmin.savePrompt(null, form({ title: 'Chain', contentTypeId: 2, steps: [{ label: 'a', note: '', promptText: 'x', exampleMediaId: null }] }), 'publish'),
    /label, a note/,
  )
})

test('everything on the form is stored and read back in order', async () => {
  const saved = await promptAdmin.savePrompt(
    null,
    form({
      title: 'Full Form',
      contentRating: 'teen',
      coverMediaId: 1,
      referenceRequired: true,
      referenceNote: 'Your face',
      referenceMediaId: 3,
      tools: [{ toolId: 2, fit: 'great' }, { toolId: 1, fit: 'good' }, { toolId: null, fit: 'good' }],
      examples: [{ mediaId: 2, note: 'first' }, { mediaId: null, note: '' }],
      faqs: [{ question: 'q1', answer: 'a1' }, { question: '', answer: '' }, { question: 'q2', answer: 'a2' }],
      quickAnswer: 'quick',
      articleHeading: 'Heading',
      articleHtml: '<p>Body<script>x</script></p>',
      relatedIds: [10, 11],
      seoTitle: 'T'.repeat(80),
      seoDescription: 'D'.repeat(200),
      verifiedBy: 1,
    }),
    'publish',
  )
  const loaded = await promptAdmin.loadPrompt(saved.id)
  assert.ok(loaded)
  assert.equal(loaded.input.contentRating, 'teen')
  assert.deepEqual(loaded.input.tools, [{ toolId: 2, fit: 'great' }, { toolId: 1, fit: 'good' }])
  assert.deepEqual(loaded.input.examples, [{ mediaId: 2, note: 'first' }])
  assert.deepEqual(loaded.input.faqs.map((faq) => faq.question), ['q1', 'q2'])
  assert.deepEqual(loaded.input.relatedIds, [10, 11])
  assert.equal(loaded.input.articleHtml, '<p>Body</p>')
  assert.equal(loaded.input.seoTitle.length, 60)
  assert.equal(loaded.input.seoDescription.length, 160)
  assert.equal(loaded.input.referenceMediaId, 3)
  assert.ok(loaded.input.lastVerified, 'choosing a verifier dates it')
  assert.deepEqual(loaded.media.map((item) => item.id).sort(), [1, 2, 3])
  assert.equal(loaded.status, 'published')

  // Turning the reference photo off clears its note but not the example face.
  await promptAdmin.savePrompt(saved.id, { ...loaded.input, referenceRequired: false }, 'draft')
  const after = await promptAdmin.loadPrompt(saved.id)
  assert.equal(after!.input.referenceNote, '')
  assert.equal(after!.input.referenceMediaId, 3)
})

test('a form posted by the browser is read defensively', () => {
  const parsed = promptAdmin.parsePromptInput(
    JSON.stringify({ title: ' T ', categoryId: '5', tools: [{ toolId: '2', fit: 'x' }, null], relatedIds: ['10', 'no', -1], contentRating: 'adult', steps: 'no' }),
  )!
  assert.equal(parsed.title, 'T')
  assert.equal(parsed.categoryId, 5)
  assert.deepEqual(parsed.tools, [{ toolId: 2, fit: 'good' }])
  assert.deepEqual(parsed.relatedIds, [10])
  assert.equal(parsed.contentRating, 'general')
  assert.deepEqual(parsed.steps, [])
  assert.equal(promptAdmin.parsePromptInput('not json'), null)
})

test('the list filters by text, status, subject, style and chains', async () => {
  const all = await promptAdmin.listPrompts({})
  assert.ok(all.totalDocs >= 6)
  assert.ok((await promptAdmin.listPrompts({ q: 'full form' })).docs.every((doc) => doc.title === 'Full Form'))
  assert.ok((await promptAdmin.listPrompts({ status: 'draft' })).docs.every((doc) => doc.status === 'draft'))
  assert.ok((await promptAdmin.listPrompts({ chains: true })).docs.every((doc) => doc.isChain))
  assert.equal((await promptAdmin.listPrompts({ categoryId: 999 })).totalDocs, 0)
})

test('deleting a prompt removes it from related lists', async () => {
  const gone = await promptAdmin.savePrompt(null, form({ title: 'Short Lived' }), 'publish')
  const other = await promptAdmin.savePrompt(null, form({ title: 'Points At It', relatedIds: [gone.id] }), 'draft')
  await promptAdmin.deletePrompt(gone.id)
  assert.equal(await promptAdmin.loadPrompt(gone.id), null)
  assert.deepEqual((await promptAdmin.loadPrompt(other.id))!.input.relatedIds, [])
})

test('a subject slug follows its name until a published prompt uses it', async () => {
  const id = await taxonomy.save('subjects', null, { name: 'Street Food', sortOrder: 4 })
  assert.equal((await taxonomy.get('subjects', id))!.slug, 'street-food')
  await taxonomy.save('subjects', id, { name: 'Street Eats', sortOrder: 4 })
  assert.equal((await taxonomy.get('subjects', id))!.slug, 'street-eats')

  await promptAdmin.savePrompt(null, form({ title: 'Stall', categoryId: id }), 'publish')
  await taxonomy.save('subjects', id, { name: 'Night Market', sortOrder: 4 })
  const locked = await taxonomy.get('subjects', id)
  assert.equal(locked!.name, 'Night Market')
  assert.equal(locked!.slug, 'street-eats')
  assert.equal(locked!.slugLocked, true)
})

test('subjects, styles, tools and content types: unique names, no deleting while used', async () => {
  await assert.rejects(taxonomy.save('tools', null, { name: '' }), AdminError)
  await assert.rejects(taxonomy.save('tools', null, { name: 'ChatGPT' }))
  await assert.rejects(taxonomy.remove('tools', 1), /used/)
  await assert.rejects(taxonomy.remove('art-styles', 3), /used/)
  await assert.rejects(taxonomy.remove('content-types', 1), /used/)
  await assert.rejects(taxonomy.remove('subjects', 5), /used/)
  const style = await taxonomy.save('art-styles', null, { name: 'Unused', helps: ['grain', ''], hurts: ['hdr'], colorHex: '#000000' })
  assert.deepEqual((await taxonomy.get('art-styles', style))!.helps, ['grain'])
  await taxonomy.remove('art-styles', style)
  assert.equal(await taxonomy.get('art-styles', style), null)
  assert.ok((await taxonomy.list('tools')).length >= 2)
})

test('admin accounts: add, change, delete, and never lock everyone out', async () => {
  await assert.rejects(people.saveUser(null, { email: 'bad', name: '', password: 'long-enough-password' }, 1), /email/)
  await assert.rejects(people.saveUser(null, { email: 'a@b.test', name: '', password: 'eleven-char' }, 1), /12 characters/)
  const id = await people.saveUser(null, { email: 'Second@Example.test', name: 'S', password: 'long-enough-password' }, 1)
  await assert.rejects(people.saveUser(null, { email: 'second@example.test', name: '', password: 'long-enough-password' }, 1), /already/)
  assert.equal(await auth.signIn('second@example.test', 'long-enough-password', 'a'), id)

  const theirs = await auth.createAdminSession(id)
  await people.saveUser(id, { email: 'second@example.test', name: 'S2', password: 'another-long-one' }, 1)
  assert.equal(await auth.userForToken(theirs), null, 'a new password signs that account out')

  await assert.rejects(people.deleteUser(1, 1), /yourself/)
  await people.deleteUser(id, 1)
  assert.equal((await people.listUsers()).some((user) => user.id === id), false)
})

test('changing your own password needs the current one and keeps this session', async () => {
  const here = await auth.createAdminSession(1)
  const elsewhere = await auth.createAdminSession(1)
  await assert.rejects(people.changePassword(1, 'wrong', 'brand-new-password', here), /current/)
  await assert.rejects(people.changePassword(1, ADMIN_PASSWORD, 'short', here), /12 characters/)
  await people.changePassword(1, ADMIN_PASSWORD, 'brand-new-password', here)
  assert.ok(await auth.userForToken(here))
  assert.equal(await auth.userForToken(elsewhere), null)
})

test('settings are saved and read by the site', async () => {
  await settings.saveAdSettings({ enabled: true, leaderboardCode: '<ins></ins>', inContentCode: '', sidebarCode: '' })
  assert.equal((await q.getAdSettings()).enabled, true)
  await settings.saveSiteSettings({ logoMediaId: 1, faviconMediaId: 3 })
  assert.deepEqual(await settings.readSiteSettings(), { logoMediaId: 1, faviconMediaId: 3 })
})

test('visitor accounts are listed with what they saved', async () => {
  const list = await people.listCustomers(1)
  assert.equal(list.docs[0].email, 'cust@example.test')
  assert.equal(list.docs[0].savedCount, 2)
  const one = await people.getCustomer(7)
  assert.deepEqual(one!.saved.map((prompt) => prompt.id), [11, 10])
})

test('the admin can preview a draft that the site cannot see', async () => {
  const draft = await promptAdmin.savePrompt(null, form({ title: 'Only Preview', coverMediaId: 1 }), 'draft')
  assert.equal((await findForPreview(draft.id))!.title, 'Only Preview')
  assert.equal(await q.getPromptBySlug(draft.slug), null)
  assert.equal(await findForPreview(999999), null)
})
