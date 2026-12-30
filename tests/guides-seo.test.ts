import assert from 'node:assert/strict'
import { test } from 'node:test'
import { articleSchema, guideMeta } from '../src/lib/seo'
import { buildLlmsText, buildSitemap, type SiteIndexData } from '../src/lib/siteIndex'

const empty: SiteIndexData = { subjects: [], tools: [], styles: [], prompts: [] }
const guide = (slug: string, authorSlug = 'writer') => ({ title: `Guide [${slug}]`, slug, summary: 'What it\nsolves.', updatedAt: '2026-12-31T00:00:00.000Z', authorSlug })

test('guide pages are in the sitemap and llms.txt only once a guide is published', () => {
  for (const data of [empty, { ...empty, guides: [] }]) {
    assert.ok(!buildSitemap(data, 3).some((entry) => /\/(guides|authors)\//.test(entry.url)))
    assert.doesNotMatch(buildLlmsText(data), /Guides/)
  }

  const data = { ...empty, guides: [guide('one'), guide('two')] }
  const added = buildSitemap(data, 3).filter((entry) => /\/(guides|authors)\//.test(entry.url))
  assert.deepEqual(added.map((entry) => entry.url.replace('https://thepromptgalaxy.com', '')), ['/guides/', '/guides/one/', '/guides/two/', '/authors/writer/'])
  assert.equal(added[1].lastModified, '2026-12-31T00:00:00.000Z')
  assert.match(buildLlmsText(data), /## Guides\n- \[Guide one\]\(https:\/\/thepromptgalaxy\.com\/guides\/one\/\): What it solves\.\n/)
})

test('a guide page has its own title and description, falling back to its title and summary', () => {
  const plain = guideMeta({ title: 'Keep a face', summary: 'S'.repeat(20), seoTitle: null, seoDescription: null })
  assert.deepEqual([plain.title.absolute, plain.description], ['Keep a face — The Prompt Galaxy', 'S'.repeat(20)])
  const written = guideMeta({ title: 'x', summary: 'y', seoTitle: 'Written title', seoDescription: 'Written description' })
  assert.deepEqual([written.title.absolute, written.description], ['Written title — The Prompt Galaxy', 'Written description'])
})

test('a guide is described as an article by a named person', () => {
  const data = articleSchema({
    path: '/guides/one/', title: 'One', description: 'About one.', image: 'https://media.example.test/a.webp',
    publishedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-31T00:00:00.000Z', author: { name: 'Test Writer', slug: 'test-writer' },
  })
  assert.equal(data['@type'], 'Article')
  assert.equal(data.headline, 'One')
  assert.equal(data.mainEntityOfPage, 'https://thepromptgalaxy.com/guides/one/')
  assert.deepEqual(data.image, ['https://media.example.test/a.webp'])
  assert.deepEqual([data.datePublished, data.dateModified], ['2026-12-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z'])
  assert.deepEqual(data.author, { '@type': 'Person', name: 'Test Writer', url: 'https://thepromptgalaxy.com/authors/test-writer/' })
  assert.deepEqual(data.publisher, { '@id': 'https://thepromptgalaxy.com/#organization' })
})
