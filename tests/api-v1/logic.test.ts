import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { ApiError, clientKey, rateLimit, respond } from '@/lib/api/v1/http'
import { toDetail, toSummary } from '@/lib/api/v1/mappers'
import { toMedia } from '@/lib/content/records'
import type { PromptRecord } from '@/lib/content/types'
import { r2Config } from '@/lib/storage'
import { decodeCursor, encodeCursor, parseQuery, promptsQuery } from '@/lib/api/v1/query'
import { promptDetail } from '@/lib/api/v1/schemas'

afterEach(() => {
  delete process.env.MEDIA_BASE_URL
  delete process.env.API_RATE_LIMIT_PER_MINUTE
  delete process.env.TRUST_CF_CONNECTING_IP
})

const stored = {
  id: 9, alt: '', filename: 'my shot.webp', mimeType: 'image/webp', filesize: 1, width: 2000, height: 1500,
  thumbFilename: null, thumbFilesize: null, thumbWidth: null, thumbHeight: null,
  cardFilename: 'my shot-800.webp', cardFilesize: 1, cardWidth: 800, cardHeight: 600,
  createdAt: new Date(), updatedAt: new Date(),
}

/** Built when called, because image addresses depend on MEDIA_BASE_URL. */
function record(changes: Partial<PromptRecord> = {}): PromptRecord {
  const media = toMedia(stored)!
  const at = '2026-12-01T10:00:00.000Z'
  return {
    id: 7, title: 'Golden Hour', slug: 'golden-hour', blurb: 'b', contentRating: 'general', publishedAt: at,
    category: { id: 1, slug: 'portrait', name: 'Portrait', description: null, colorHex: null, sortOrder: 1, updatedAt: at },
    style: { id: 2, slug: 'realistic', name: 'Realistic', colorHex: null, sortOrder: 1, updatedAt: at },
    contentType: { id: 3, slug: 'single', name: 'Single', usesSteps: false },
    usesSteps: false,
    tools: [{ id: 4, slug: 'chatgpt', name: 'ChatGPT', vendor: null, sortOrder: 1, supportsReferenceImage: true, active: true, updatedAt: at, fit: 'great' }],
    cover: media, referenceRequired: false, referenceNote: null, referenceImage: null, promptText: 'do it',
    steps: [], examples: [{ image: media, note: 'v1' }, { image: null, note: null }],
    faqs: [{ question: 'q', answer: 'a' }], relatedIds: [], quickAnswer: null, articleHeading: null, articleHtml: null,
    seoTitle: 'secret', seoDescription: 'secret', verifiedByName: 'secret', lastVerified: null, createdAt: at, updatedAt: at,
    ...changes,
  }
}

test('detail matches the schema exactly and leaks nothing else', () => {
  const detail = toDetail(record())
  assert.deepEqual(promptDetail.strict().parse(detail), detail)
  assert.doesNotMatch(JSON.stringify(detail), /secret/)
  assert.equal(detail.tools.length, 1)
  assert.equal(detail.examples.length, 1)
  assert.equal(detail.webUrl, 'https://thepromptgalaxy.com/portrait/realistic/golden-hour/')
})

test('image URLs are on our own domain, with or without MEDIA_BASE_URL', () => {
  assert.equal(toSummary(record()).cover!.url, 'https://thepromptgalaxy.com/api/media/file/my%20shot.webp')
  process.env.MEDIA_BASE_URL = 'https://media.thepromptgalaxy.com/'
  const cover = toSummary(record()).cover!
  assert.equal(cover.url, 'https://media.thepromptgalaxy.com/my%20shot.webp')
  assert.equal(cover.card!.url, 'https://media.thepromptgalaxy.com/my%20shot-800.webp')
  assert.equal(cover.thumbnail, null)
  assert.equal(cover.alt, 'Golden Hour')
})

test('a chain prompt returns steps instead of prompt text', () => {
  const chain = record({ usesSteps: true, steps: [{ label: 'Base', note: 'n', promptText: 'p', image: null }] })
  const detail = toDetail(chain)
  assert.equal(detail.promptText, null)
  assert.equal(detail.steps[0].label, 'Base')
  assert.deepEqual(detail.examples, [])
})

test('query parsing: defaults, limits and no access to mature content', () => {
  const parse = (query: string) => parseQuery(promptsQuery, new URL(`https://x.test/?${query}`))
  assert.deepEqual(parse('tool=&extra=1'), { maxRating: 'general', sort: 'newest', limit: 20 })
  assert.equal(parse('limit=50&tool=3').tool, 3)
  for (const bad of ['maxRating=mature', 'limit=51', 'limit=0', 'tool=chatgpt', 'reference=yes']) {
    assert.throws(() => parse(bad), ApiError, bad)
  }
})

test('cursor round trip, and tampered cursors are rejected', () => {
  const cursor = { publishedAt: '2026-12-01T10:00:00.000Z', id: 7 }
  assert.deepEqual(decodeCursor(encodeCursor(cursor)), cursor)
  for (const bad of ['', 'abc', Buffer.from('["x",1]').toString('base64url')]) {
    assert.throws(() => decodeCursor(bad), ApiError)
  }
})

test('ETag gives 304, errors are not cached and internals are hidden', async () => {
  const request = (headers: Record<string, string> = {}) => new Request('https://x.test/', { headers })
  const first = await respond(request({ 'x-forwarded-for': '10.0.0.1' }), async () => ({ data: 1 }))
  const etag = first.headers.get('etag')!
  const second = await respond(request({ 'x-forwarded-for': '10.0.0.1', 'if-none-match': `W/${etag}` }), async () => ({ data: 1 }))
  assert.equal(second.status, 304)
  const log = console.error
  console.error = () => {}
  const failed = await respond(request(), async () => { throw new Error('password=hunter2') })
  console.error = log
  assert.equal(failed.status, 500)
  assert.equal(failed.headers.get('cache-control'), 'no-store')
  assert.doesNotMatch(await failed.text(), /hunter2/)
})

test('rate limit counts per client and resets after a minute', () => {
  process.env.API_RATE_LIMIT_PER_MINUTE = '2'
  assert.equal(rateLimit('a', 1000), 0)
  assert.equal(rateLimit('a', 1000), 0)
  assert.equal(rateLimit('a', 1000), 60)
  assert.equal(rateLimit('b', 1000), 0)
  assert.equal(rateLimit('a', 61_000), 0)
})

test('a forged client address is ignored', () => {
  const headers = new Headers({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2', 'cf-connecting-ip': '3.3.3.3' })
  assert.equal(clientKey(headers), '2.2.2.2')
  process.env.TRUST_CF_CONNECTING_IP = 'true'
  assert.equal(clientKey(headers), '3.3.3.3')
})

test('R2 is all or nothing', () => {
  const full = {
    R2_ENDPOINT: 'https://acc.r2.cloudflarestorage.com', R2_BUCKET: 'tpg-media',
    R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'key', MEDIA_BASE_URL: 'https://media.thepromptgalaxy.com',
  }
  assert.equal(r2Config({}), null)
  assert.equal(r2Config(full)?.bucket, 'tpg-media')
  for (const name of Object.keys(full)) {
    assert.throws(() => r2Config({ ...full, [name]: '' }), new RegExp(name), name)
  }
})

test('the reference image is exposed like any other image, and is null when unset', () => {
  assert.equal(toSummary(record()).referenceImage, null)
  process.env.MEDIA_BASE_URL = 'https://media.thepromptgalaxy.com'
  const withRef = record({ referenceImage: toMedia(stored) })
  for (const out of [toSummary(withRef), toDetail(withRef)]) {
    assert.equal(out.referenceImage!.url, 'https://media.thepromptgalaxy.com/my%20shot.webp')
    assert.equal(out.referenceImage!.width, 2000)
    assert.equal(out.referenceImage!.height, 1500)
    assert.equal(out.referenceImage!.alt, 'Golden Hour: original reference photo')
  }
  assert.deepEqual(promptDetail.strict().parse(toDetail(withRef)), toDetail(withRef))
})
