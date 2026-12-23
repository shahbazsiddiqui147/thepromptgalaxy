// End-to-end checks against a running build that uses the seeded throwaway database.
// It edits data, so re-create the database and seed again before a second run.
//   node --env-file=.env --import tsx tests/api-v1/local/check.ts http://127.0.0.1:3111
import assert from 'node:assert/strict'
import type { z } from 'zod'
import * as s from '../../../src/lib/api/v1/schemas'
import { LOCAL_ADMIN } from './admin'

const BASE = process.argv[2] ?? 'http://127.0.0.1:3111'
if (!['127.0.0.1', 'localhost'].includes(new URL(BASE).hostname)) throw new Error('Local server only')

let passed = 0
const failures: string[] = []
async function check(name: string, run: () => Promise<void>) {
  try {
    await run()
    passed++
    console.log(`PASS ${name}`)
  } catch (error) {
    failures.push(name)
    console.log(`FAIL ${name}\n     ${(error as Error).message.split('\n').slice(0, 6).join('\n     ')}`)
  }
}

const get = (path: string, headers: Record<string, string> = {}) =>
  fetch(BASE + path, { headers, redirect: 'manual' })

/** 200, and the body is exactly the documented shape (nothing missing, nothing extra). */
async function ok<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const response = await get(path)
  assert.equal(response.status, 200, `${path} -> ${response.status}`)
  const body = await response.json()
  assert.deepEqual(schema.parse(body), body, `${path} has fields outside the contract`)
  return body as z.infer<T>
}

const ids = async (query: string) => (await ok(`/api/v1/prompts/?${query}`, s.promptsResponse)).data.map((p) => p.id)

const ids_ = { cat: {} as Record<string, number>, style: {} as Record<string, number>, tool: {} as Record<string, number> }
let chainType = 0

await check('meta: counts and content types', async () => {
  const { data } = await ok('/api/v1/meta/', s.metaResponse)
  assert.deepEqual(data.counts, { prompts: 6, tools: 2, styles: 2, categories: 2 })
  assert.equal(data.apiVersion, '1')
  assert.equal(data.maintenance, false)
  assert.equal((await ok('/api/v1/meta/?maxRating=teen', s.metaResponse)).data.counts.prompts, 7)
  chainType = data.contentTypes.find((t) => t.usesSteps)!.id
})

await check('tools: inactive hidden, counts per tool', async () => {
  const { data } = await ok('/api/v1/tools/', s.toolsResponse)
  assert.deepEqual(data.map((t) => [t.name, t.promptCount]), [['ChatGPT', 5], ['Gemini', 2]])
  for (const t of data) ids_.tool[t.name] = t.id
})

await check('styles: order and counts', async () => {
  const { data } = await ok('/api/v1/styles/', s.stylesResponse)
  assert.deepEqual(data.map((t) => [t.name, t.promptCount]), [['Realistic', 4], ['Cinematic', 2]])
  for (const t of data) ids_.style[t.name] = t.id
})

await check('categories: counts follow the rating filter', async () => {
  const general = await ok('/api/v1/categories/', s.categoriesResponse)
  assert.deepEqual(general.data.map((t) => t.promptCount), [5, 1])
  const teen = await ok('/api/v1/categories/?maxRating=teen', s.categoriesResponse)
  assert.deepEqual(teen.data.map((t) => t.promptCount), [5, 2])
  ids_.cat.portrait = general.data[0].id
  ids_.cat.couple = general.data[1].id
})

await check('prompts: newest first, no draft, teen or mature by default', async () => {
  assert.deepEqual(await ids(''), [9, 3, 2, 1, 8, 7])
  assert.deepEqual(await ids('maxRating=teen'), [9, 4, 3, 2, 1, 8, 7])
})

await check('prompts: cursor walks every row once, including equal publish times', async () => {
  for (const limit of [1, 2, 5]) {
    const seen: number[] = []
    let cursor: string | null = null
    do {
      const page: z.infer<typeof s.promptsResponse> = await ok(
        `/api/v1/prompts/?limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`,
        s.promptsResponse,
      )
      seen.push(...page.data.map((p) => p.id))
      cursor = page.nextCursor
      assert.ok(seen.length <= 6, 'cursor repeats rows')
    } while (cursor)
    assert.deepEqual(seen, [9, 3, 2, 1, 8, 7], `limit=${limit}`)
  }
})

await check('prompts: each filter', async () => {
  assert.deepEqual(await ids(`tool=${ids_.tool.Gemini}`), [2, 1])
  assert.deepEqual(await ids(`category=${ids_.cat.couple}`), [2])
  assert.deepEqual(await ids(`category=${ids_.cat.couple}&maxRating=teen`), [4, 2])
  assert.deepEqual(await ids(`style=${ids_.style.Cinematic}`), [3, 2])
  assert.deepEqual(await ids(`contentType=${chainType}`), [3])
  assert.deepEqual(await ids('reference=true'), [1])
  assert.deepEqual(await ids('reference=false'), [9, 3, 2, 8, 7])
  assert.deepEqual(await ids(`tool=${ids_.tool.ChatGPT}&style=${ids_.style.Realistic}`), [9, 1, 8, 7])
})

await check('prompts: search, and wildcard characters are literal', async () => {
  assert.deepEqual(await ids('q=beach'), [2])
  assert.deepEqual(await ids('q=BEACH'), [2])
  assert.deepEqual(await ids(`q=${encodeURIComponent('100%')}`), [7])
  assert.deepEqual(await ids(`q=${encodeURIComponent('%')}`), [7])
  assert.deepEqual(await ids('q=_'), [])
  assert.deepEqual(await ids('q=nothinglikethis'), [])
})

await check('errors: bad input is 400, hidden prompts are 404', async () => {
  const expected: [string, number][] = [
    ['/api/v1/prompts/?maxRating=mature', 400],
    ['/api/v1/prompts/?limit=100', 400],
    ['/api/v1/prompts/?cursor=abc', 400],
    ['/api/v1/prompts/?tool=chatgpt', 400],
    ['/api/v1/prompts/4/', 404],
    ['/api/v1/prompts/5/', 404],
    ['/api/v1/prompts/5/?maxRating=teen', 404],
    ['/api/v1/prompts/6/', 404],
    ['/api/v1/prompts/999999/', 404],
    ['/api/v1/prompts/abc/', 404],
  ]
  for (const [path, status] of expected) {
    const response = await get(path)
    assert.equal(response.status, status, path)
    assert.equal(response.headers.get('cache-control'), 'no-store', path)
    s.errorResponse.parse(await response.json())
  }
  await ok('/api/v1/prompts/4/?maxRating=teen', s.promptResponse)
})

await check('detail: full single prompt, working image URLs, nothing private', async () => {
  const { data } = await ok('/api/v1/prompts/1/', s.promptResponse)
  assert.equal(data.promptText, 'Golden Hour Portrait prompt text')
  assert.equal(data.referenceNote, 'Face only')
  assert.equal(data.faqs.length, 1)
  assert.equal(data.examples.length, 1)
  assert.deepEqual(data.tools.map((t) => [t.name, t.fit]), [['ChatGPT', 'great'], ['Gemini', 'good']])
  assert.doesNotMatch(JSON.stringify(data), /must not appear|local-admin|r2\.cloudflarestorage|blob\.vercel/)
  for (const url of [data.cover!.url, data.cover!.thumbnail!.url, data.cover!.card!.url, data.examples[0].image.url]) {
    assert.ok(url.startsWith('https://thepromptgalaxy.com/api/media/file/'), url)
    const file = await get(new URL(url).pathname)
    assert.equal(file.status, 200, url)
    assert.match(file.headers.get('content-type') ?? '', /^image\//)
  }
})

await check('detail: chain prompt returns steps', async () => {
  const { data } = await ok('/api/v1/prompts/3/', s.promptResponse)
  assert.equal(data.promptText, null)
  assert.deepEqual(data.steps.map((step) => step.label), ['Base', 'Relight'])
  assert.ok(data.steps[0].image)
  assert.equal(data.steps[1].image, null)
  assert.equal(data.contentType.usesSteps, true)
})

await check('openapi, caching, ETag, CORS and trailing slash', async () => {
  const spec = await (await get('/api/v1/openapi.json')).json()
  assert.equal(Object.keys(spec.paths).length, 6)
  const first = await get('/api/v1/prompts/')
  assert.match(first.headers.get('cache-control') ?? '', /s-maxage=300/)
  assert.equal(first.headers.get('access-control-allow-origin'), '*')
  const again = await get('/api/v1/prompts/', { 'if-none-match': first.headers.get('etag')! })
  assert.equal(again.status, 304)
  const noSlash = await get('/api/v1/prompts')
  assert.equal(noSlash.status, 308)
  assert.match(noSlash.headers.get('location') ?? '', /\/api\/v1\/prompts\/$/)
  assert.equal((await get('/api/health/')).status, 200)
})

const canonical = '/portrait-photography/realistic/golden-hour-portrait/'
const location = async (path: string) => {
  const response = await get(path)
  const header = response.headers.get('location')
  return [response.status, header ? new URL(header, BASE).pathname : null] as const
}

await check('/p/{id}/ redirects to the canonical URL', async () => {
  assert.deepEqual(await location('/p/1/'), [308, canonical])
  assert.equal((await get(canonical)).status, 200)
  for (const path of ['/p/6/', '/p/999999/', '/p/abc/']) assert.equal((await get(path)).status, 404, path)
  assert.match(await (await get('/robots.txt')).text(), /Disallow: \/p\//)
})

await check('wrong category or style in a prompt URL is a real 308', async () => {
  assert.deepEqual(await location('/couple-photography/cinematic/golden-hour-portrait/'), [308, canonical])
  assert.equal((await get('/portrait-photography/realistic/no-such-prompt/')).status, 404)
})

let token = ''
async function admin(method: string, path: string, body: unknown) {
  const response = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const json = await response.json()
  assert.ok(response.ok, `${method} ${path} -> ${response.status} ${JSON.stringify(json).slice(0, 300)}`)
  return json
}
const save = async (id: number, body: Record<string, unknown>, draft = false) =>
  (await admin('PATCH', `/api/prompts/${id}/?depth=0${draft ? '&draft=true' : ''}`, body)).doc

await check('slug lock: renaming a published prompt keeps URL and publish date', async () => {
  token = (await admin('POST', '/api/users/login/', LOCAL_ADMIN)).token
  const doc = await save(1, { title: 'Renamed Sunset Portrait', _status: 'published' })
  assert.equal(doc.slug, 'golden-hour-portrait')
  assert.equal(new Date(doc.publishedAt).toISOString(), '2026-12-01T10:00:00.000Z')
  const { data } = await ok('/api/v1/prompts/1/', s.promptResponse)
  assert.equal(data.title, 'Renamed Sunset Portrait')
  assert.equal(data.webUrl, `https://thepromptgalaxy.com${canonical}`)
  assert.deepEqual(await location('/p/1/'), [308, canonical])
  assert.equal((await get(canonical)).status, 200)
})

await check('slug lock: a never-published draft still follows its title, then locks', async () => {
  const draft = await save(6, { title: 'Draft Renamed' }, true)
  assert.equal(draft.slug, 'draft-renamed')
  assert.ok(!draft.publishedAt)
  const published = await save(6, { title: 'Now Published', _status: 'published' })
  assert.equal(published.slug, 'now-published')
  assert.ok(published.publishedAt)
  const renamed = await save(6, { title: 'Renamed Once More', _status: 'published' })
  assert.equal(renamed.slug, 'now-published')
  assert.equal(renamed.publishedAt, published.publishedAt)
})

await check('slug lock: unpublishing does not unlock', async () => {
  const hidden = await save(2, { title: 'Beach Couple Hidden', _status: 'draft' })
  assert.equal(hidden.slug, 'beach-couple')
  assert.equal((await get('/api/v1/prompts/2/')).status, 404)
  assert.equal((await get('/p/2/')).status, 404)
  const back = await save(2, { title: 'Beach Couple Again', _status: 'published' })
  assert.equal(back.slug, 'beach-couple')
  assert.equal(new Date(back.publishedAt).toISOString(), '2026-12-02T10:00:00.000Z')
})

await check('moving a prompt to another category redirects the old URL', async () => {
  await save(1, { subject: ids_.cat.couple, _status: 'published' })
  const moved = '/couple-photography/realistic/golden-hour-portrait/'
  assert.deepEqual(await location('/p/1/'), [308, moved])
  assert.deepEqual(await location(canonical), [308, moved])
  assert.equal((await get(moved)).status, 200)
})

await check('rate limit answers 429 with Retry-After', async () => {
  let last: Response | undefined
  for (let i = 0; i < 1100; i++) {
    last = await get('/api/v1/openapi.json', { 'x-forwarded-for': 'rate-limit-test' })
    await last.arrayBuffer()
    if (last.status === 429) break
  }
  assert.equal(last!.status, 429)
  assert.ok(Number(last!.headers.get('retry-after')) > 0)
  assert.equal((await get('/api/v1/openapi.json')).status, 200, 'other clients are unaffected')
})

console.log(`\n${passed} passed, ${failures.length} failed`)
process.exit(failures.length ? 1 : 0)
