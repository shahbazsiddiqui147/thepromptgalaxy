import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  STATIC_PAGES,
  categoryMeta,
  clampDescription,
  comboMeta,
  comboTitle,
  filterRobots,
  hubRobots,
  hubSchema,
  pageSchema,
  pageTitle,
  relFor,
  siteSchema,
  styleMeta,
  toolMeta,
} from '../src/lib/seo'
import robots from '../src/app/robots'
import * as robotsRoute from '../src/app/robots'
import { buildSitemap, type SiteIndexData } from '../src/lib/siteIndex'

const titleFits = (value: string) => assert.ok(value.length >= 45 && value.length <= 60, `title ${value.length}: ${value}`)
const descriptionFits = (value: string) => assert.ok(value.length >= 130 && value.length <= 155, `description ${value.length}: ${value}`)

test('a filter or sort parameter keeps a page out of the index but lets links be followed', () => {
  for (const key of ['style', 'tool', 'subject', 'sort']) {
    assert.deepEqual(filterRobots({ [key]: 'x' }), { index: false, follow: true }, key)
    assert.deepEqual(filterRobots({ [key]: '' }), { index: false, follow: true }, `empty ${key}`)
  }
  assert.equal(filterRobots({}), undefined)
  assert.equal(filterRobots({ utm_source: 'x', style: undefined }), undefined)
})

test('only links that add a filter or sort are nofollow', () => {
  for (const href of ['/retro/?tool=chatgpt', '/retro/?style=a&sort=new', '/tool/flux/?subject=retro', '/search/?q=x&sort=new']) assert.equal(relFor(href), 'nofollow', href)
  for (const href of ['/retro/', '/tool/', '/#categories', '/search/?q=x']) assert.equal(relFor(href), undefined, href)
})

test('every fixed page has a title and description of the right length, all different', () => {
  const pages = Object.entries(STATIC_PAGES)
  assert.deepEqual(pages.map(([path]) => path).sort(), ['/', '/about/', '/browse/', '/chains/', '/contact/', '/guides/', '/premium/', '/privacy/', '/search/', '/style/', '/submit/', '/tool/'])
  for (const [, page] of pages) {
    titleFits(page.title.absolute)
    descriptionFits(page.description)
  }
  assert.equal(new Set(pages.map(([, p]) => p.title.absolute)).size, pages.length)
  assert.equal(new Set(pages.map(([, p]) => p.description)).size, pages.length)
})

test('category and tool pages fit for every name in the library, and for longer and shorter ones', () => {
  for (const name of ['Comic', 'Fashion', 'Painterly', 'Portrait Photography', 'Retro', 'Seasonal & Holidays', 'Travel', 'Pets', 'Food and Drink']) {
    const meta = categoryMeta(name, null)
    titleFits(meta.title.absolute)
    descriptionFits(meta.description)
    assert.ok(meta.title.absolute.includes(name) && meta.description.includes(name))
  }
  for (const name of ['ChatGPT', 'Flux', 'Midjourney', 'Nano Banana', 'Seedream', 'Sora', 'Adobe Firefly']) {
    const meta = toolMeta(name)
    titleFits(meta.title.absolute)
    descriptionFits(meta.description)
    assert.ok(meta.title.absolute.includes(name) && meta.description.includes(name))
  }
})

test('a description written in the admin is kept, and extended when it is short', () => {
  const short = 'AI photo prompts for New Year, winter and festive moments, built around your own face.'
  const extended = categoryMeta('Seasonal & Holidays', short).description
  assert.ok(extended.startsWith(short))
  descriptionFits(extended)

  const good = `${'Hand-picked festive portraits you can copy, '.repeat(3)}ready to use.`.slice(0, 140)
  assert.equal(categoryMeta('Retro', good).description, good)
})

test('the site name is dropped only when it would push a title past 60 characters', () => {
  assert.equal(pageTitle('Executive Profile Headshot').absolute, 'Executive Profile Headshot — The Prompt Galaxy')
  for (const long of ['Founder Portrait Prompt for Press Profiles', 'Natural Light Portrait Prompt for ChatGPT', 'Korean Drama Snow Photo Prompt (3 Panels)']) assert.equal(pageTitle(long).absolute, long)
})

test('combination pages: in range, and no word said twice in a row', () => {
  const pairs = [
    ['80s & 90s Flash', 'Retro'],
    ['Black & White Editorial', 'Fashion'],
    ['Black & White Editorial', 'Portrait Photography'],
    ['Professional Studio', 'Portrait Photography'],
    ['Cinematic Portrait', 'Portrait Photography'],
    ['Cozy & Seasonal', 'Seasonal & Holidays'],
  ]
  for (const [style, subject] of pairs) {
    const title = comboTitle(style, subject).absolute
    titleFits(title)
    assert.doesNotMatch(title, /\b(\w+) \1\b/, title)
  }
})

test('a long description is cut at a clause, not mid-sentence', () => {
  const wet = 'Upload a clear selfie and paste this prompt to get a black and white close-up with damp, slicked-back hair and water beading on your skin, lit hard from one side.'
  assert.equal(clampDescription(wet), 'Upload a clear selfie and paste this prompt to get a black and white close-up with damp, slicked-back hair and water beading on your skin.')
  assert.equal(clampDescription('Short and fine.'), 'Short and fine.')
  const unbroken = clampDescription('word '.repeat(60))
  assert.ok(unbroken.length <= 155 && unbroken.endsWith('word…'), unbroken)
})

const graph = (schema: Record<string, unknown>) => schema['@graph'] as Record<string, unknown>[]

test('the home page describes the site and the organisation', () => {
  const [organization, website] = graph(siteSchema())
  assert.equal(organization['@type'], 'Organization')
  assert.equal(website['@type'], 'WebSite')
  assert.equal(website.url, 'https://thepromptgalaxy.com/')
  assert.deepEqual(website.publisher, { '@id': organization['@id'] })
})

test('a hub page is a collection with breadcrumbs, listing what it links to', () => {
  const [page, trail] = graph(
    hubSchema({
      path: '/tool/flux/',
      name: 'Flux',
      description: 'd',
      crumbs: [{ name: 'Tools', path: '/tool/' }, { name: 'Flux', path: '/tool/flux/' }],
      items: [{ name: 'One', path: '/retro/a/one/' }],
    }),
  )
  assert.equal(page['@type'], 'CollectionPage')
  assert.equal(page.url, 'https://thepromptgalaxy.com/tool/flux/')
  assert.equal(trail['@type'], 'BreadcrumbList')
  assert.deepEqual(
    (trail.itemListElement as { name: string; item: string }[]).map((e) => [e.name, e.item]),
    [['Home', 'https://thepromptgalaxy.com/'], ['Tools', 'https://thepromptgalaxy.com/tool/'], ['Flux', 'https://thepromptgalaxy.com/tool/flux/']],
  )
  assert.equal((page.mainEntity as { itemListElement: { url: string }[] }).itemListElement[0].url, 'https://thepromptgalaxy.com/retro/a/one/')
  assert.equal(graph(hubSchema({ path: '/comic/', name: 'Comic', description: 'd', crumbs: [], items: [] }))[0].mainEntity, undefined)
})

test('style and combination pages fit for every name in the library, and for shorter ones', () => {
  for (const name of ['Black & White Editorial', 'Cozy & Seasonal', 'Cinematic Portrait', 'Professional Studio', '80s & 90s Flash', 'Comic', 'Oil Painting']) {
    const meta = styleMeta(name)
    titleFits(meta.title.absolute)
    descriptionFits(meta.description)
    assert.ok(meta.title.absolute.includes(name) && meta.description.includes(name), name)
  }
  for (const [style, subject] of [['80s & 90s Flash', 'Retro'], ['Black & White Editorial', 'Fashion'], ['Black & White Editorial', 'Portrait Photography'], ['Professional Studio', 'Portrait Photography'], ['Cinematic Portrait', 'Portrait Photography'], ['Cozy & Seasonal', 'Seasonal & Holidays']]) {
    const meta = comboMeta(style, subject)
    assert.deepEqual(meta.title, comboTitle(style, subject))
    descriptionFits(meta.description)
    assert.ok(meta.description.includes(style) && meta.description.includes(subject), meta.description)
  }
})

test('a page with no published prompts stays out of the index until it has one', () => {
  const hidden = { index: false, follow: true }
  assert.deepEqual(hubRobots(0, {}), hidden)
  assert.equal(hubRobots(1, {}), undefined)
  assert.deepEqual(hubRobots(5, { sort: 'new' }), hidden)
})

test('the sitemap leaves out category, tool and style pages that have no prompts', () => {
  const item = (slug: string) => ({ name: slug, slug, updatedAt: '2026-12-29T00:00:00.000Z' })
  const data: SiteIndexData = {
    subjects: [item('retro'), item('comic')],
    tools: [item('chatgpt'), item('flux')],
    styles: [item('flash'), item('oil')],
    prompts: [{ title: 'One', slug: 'one', summary: '', subjectSlug: 'retro', styleSlug: 'flash', toolSlugs: ['chatgpt'], isChain: false, updatedAt: '2026-12-29T00:00:00.000Z' }],
  }
  const paths = buildSitemap(data, 3).map((entry) => new URL(entry.url).pathname)
  for (const path of ['/retro/', '/tool/chatgpt/', '/style/flash/', '/retro/flash/one/', '/tool/', '/style/']) assert.ok(paths.includes(path), path)
  for (const path of ['/comic/', '/tool/flux/', '/style/oil/']) assert.ok(!paths.includes(path), path)
})

test('the sitemap lists /chains/ only once a chain is published', () => {
  const prompt = { title: 'One', slug: 'one', summary: '', subjectSlug: 'retro', styleSlug: 'flash', toolSlugs: [], updatedAt: '2026-12-29T00:00:00.000Z' }
  const paths = (isChain: boolean) =>
    buildSitemap({ subjects: [], tools: [], styles: [], prompts: [{ ...prompt, isChain }] }, 3).map((entry) => new URL(entry.url).pathname)
  assert.ok(!paths(false).includes('/chains/'))
  assert.ok(paths(true).includes('/chains/'))
})

test('robots.txt keeps crawlers off filter and sort addresses, first or later in the query', () => {
  const { rules } = robots()
  const disallow = (Array.isArray(rules) ? rules[0] : rules).disallow as string[]
  for (const key of ['style', 'tool', 'subject', 'sort']) for (const rule of [`/*?${key}=`, `/*&${key}=`]) assert.ok(disallow.includes(rule), rule)
  for (const rule of ['/admin/', '/api/', '/p/']) assert.ok(disallow.includes(rule), rule)
})

test('a rehearsal copy (SITE_NOINDEX=true) asks crawlers to stay off the whole site', () => {
  process.env.SITE_NOINDEX = 'true'
  try {
    assert.deepEqual(robots(), { rules: { userAgent: '*', disallow: '/' } })
  } finally {
    delete process.env.SITE_NOINDEX
  }
})

test('robots.txt is written per request, because SITE_NOINDEX is not set while the image is built', () => {
  assert.equal((robotsRoute as { dynamic?: string }).dynamic, 'force-dynamic')
})

test('a fixed page says what kind of page it is', () => {
  const page = pageSchema('AboutPage', '/about/')
  assert.equal(page['@context'], 'https://schema.org')
  assert.equal(page['@type'], 'AboutPage')
  assert.equal(page.url, 'https://thepromptgalaxy.com/about/')
  assert.equal(page.name, STATIC_PAGES['/about/'].title.absolute)
  assert.equal(page.description, STATIC_PAGES['/about/'].description)
  assert.deepEqual(page.isPartOf, { '@id': 'https://thepromptgalaxy.com/#website' })
})
