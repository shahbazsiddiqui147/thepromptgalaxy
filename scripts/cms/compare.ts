/**
 * Asks an old and a new build of the site the same questions and reports every
 * difference. Both must run on this machine against the same data: Payload's
 * tables for the old one, their copy in cms for the new one.
 *
 *   node --import tsx scripts/cms/compare.ts <old url> <new url>
 *
 * With COMPARE_EMAIL and COMPARE_PASSWORD (an account in both) and DATABASE_URI
 * set, it also compares what a signed-in visitor sees. That part saves and
 * unsaves a prompt, and puts it back.
 */
import { isDeepStrictEqual } from 'node:util'

const [oldBase, newBase] = process.argv.slice(2).map((url) => url?.replace(/\/$/, ''))
for (const url of [oldBase, newBase]) {
  if (!url || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Give two local URLs: <old> <new>')
}

type Reply = { status: number; headers: Headers; body: string }

async function ask(base: string, path: string, init: RequestInit = {}): Promise<Reply> {
  const response = await fetch(base + path, { redirect: 'manual', ...init })
  return { status: response.status, headers: response.headers, body: await response.text() }
}

/** What a visitor or crawler sees: scripts, asset names and per-build ids removed. */
function visible(html: string): string {
  const data = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(
    (match) => `<json-ld>${JSON.stringify(JSON.parse(match[1]))}</json-ld>`,
  )
  const page = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<link rel="(?:preload|modulepreload|stylesheet|preconnect|dns-prefetch)"[^>]*>/g, '')
    .replace(/<input type="hidden" name="\$ACTION[^>]*>/g, '')
    .replace(/<meta name="next-size-adjust"[^>]*>/g, '')
  return [...data, page].join('\n').replace(/></g, '>\n<')
}

const internalLinks = (html: string) =>
  [...html.matchAll(/<a\b[^>]*?href="(\/[^"#]*)/g)]
    .map((match) => match[1].replace(/&amp;/g, '&'))
    .filter((path) => !/^\/(_next|admin|dashboard|api)\b/.test(path))

let compared = 0
const statuses = new Map<number, number>()
const differences: string[] = []

function firstDifference(a: string, b: string): string {
  const left = a.split('\n')
  const right = b.split('\n')
  const at = left.findIndex((line, i) => line !== right[i])
  const index = at === -1 ? left.length : at
  const show = (lines: string[]) => (lines[index] ?? '(nothing)').slice(0, 300)
  return `line ${index + 1}\n      old: ${show(left)}\n      new: ${show(right)}`
}

const HEADERS = ['content-type', 'location', 'cache-control', 'access-control-allow-origin', 'etag']

function report(label: string, before: Reply, after: Reply, kind: 'html' | 'json' | 'text') {
  compared++
  statuses.set(after.status, (statuses.get(after.status) ?? 0) + 1)
  if (process.env.COMPARE_LIST) console.log(`${before.status} ${after.status} ${before.body.length} ${label}`)
  const problems: string[] = []
  if (before.status !== after.status) problems.push(`status ${before.status} -> ${after.status}`)
  // A page's ETag and caching follow from its bytes, which differ by build; the API's must match.
  for (const name of kind === 'html' ? ['location'] : HEADERS) {
    if (before.headers.get(name) !== after.headers.get(name)) {
      problems.push(`${name}: ${before.headers.get(name)} -> ${after.headers.get(name)}`)
    }
  }
  if (kind === 'json') {
    const parse = (body: string) => (body ? JSON.parse(body) : null)
    const a = parse(before.body)
    const b = parse(after.body)
    if (!isDeepStrictEqual(a, b)) problems.push(firstDifference(JSON.stringify(a, null, 1), JSON.stringify(b, null, 1)))
  } else {
    const a = kind === 'html' ? visible(before.body) : before.body
    const b = kind === 'html' ? visible(after.body) : after.body
    if (a !== b) problems.push(firstDifference(a, b))
  }
  if (problems.length > 0) differences.push(`${label}\n    ${problems.join('\n    ')}`)
}

async function both(path: string, kind: 'html' | 'json' | 'text', init: RequestInit = {}, label = path) {
  const [before, after] = await Promise.all([ask(oldBase, path, init), ask(newBase, path, init)])
  report(label, before, after, kind)
  return { before, after }
}

// --- pages: follow every internal link, plus addresses nothing links to ---
const seeds = [
  '/', '/browse/', '/search/', '/search/?q=portrait', '/search/?q=golden+hour', '/search/?q=hour+golden&sort=new', '/search/?q=100%25',
  '/search/?q=zzzz', '/search/?q=portrait&subject=portrait-photography&tool=chatgpt', '/premium/', '/login/', '/login/?error=invalid_credentials',
  '/register/', '/register/?error=email_taken', '/account/', '/account/collection/', '/chains/', '/chains/?sort=new', '/style/', '/tool/',
  '/about/', '/contact/', '/privacy/', '/submit/', '/nope/', '/nope/nope/', '/nope/nope/nope/', '/style/nope/', '/tool/nope/',
  '/style/empty-style/', '/empty-category/', '/tool/unused-tool/', '/tool/retired-tool/', '/portrait-photography/empty-style/',
  '/portrait-photography/realistic/unfinished-draft/', '/couple-photography/realistic/golden-hour-portrait/',
  ...Array.from({ length: 50 }, (_, id) => `/p/${id}/`), '/p/abc/', '/p/99999999999/',
]

const queue = [...seeds]
const seen = new Set(queue)
while (queue.length > 0) {
  const batch = queue.splice(0, 8)
  await Promise.all(
    batch.map(async (path) => {
      const { before, after } = await both(path, 'html')
      for (const link of [...internalLinks(before.body), ...internalLinks(after.body)]) {
        if (!seen.has(link)) {
          seen.add(link)
          queue.push(link)
        }
      }
    }),
  )
}
const pages = compared

for (const path of ['/sitemap.xml', '/llms.txt', '/robots.txt']) await both(path, 'text')

// --- API ---
const ratings = ['', 'maxRating=teen']
for (const rating of ratings) {
  for (const path of ['meta', 'categories', 'styles', 'tools', 'prompts']) await both(`/api/v1/${path}/?${rating}`, 'json')
}
const json = async (path: string) => JSON.parse((await ask(oldBase, path)).body) as { data: { id: number }[]; nextCursor?: string | null }
const [categories, styles, tools, meta] = await Promise.all(
  ['categories', 'styles', 'tools', 'meta'].map((name) => ask(oldBase, `/api/v1/${name}/`).then((reply) => JSON.parse(reply.body).data)),
)

const filters = [
  'reference=true', 'reference=false', 'q=portrait', 'q=golden+hour', 'q=100%25', 'q=zzzz', 'limit=50', 'limit=0', 'limit=51',
  'maxRating=mature', 'cursor=abc', 'tool=chatgpt',
  ...tools.map((item: { id: number }) => `tool=${item.id}`),
  ...categories.map((item: { id: number }) => `category=${item.id}`),
  ...styles.map((item: { id: number }) => `style=${item.id}`),
  ...meta.contentTypes.map((item: { id: number }) => `contentType=${item.id}`),
]
for (const filter of filters) for (const rating of ratings) await both(`/api/v1/prompts/?${filter}&${rating}`, 'json')

// Walk every page of the list one and seven at a time, through the old build's cursors.
for (const limit of [1, 7]) {
  let cursor: string | null | undefined = ''
  let steps = 0
  while (cursor !== null && steps++ < 100) {
    const path: string = `/api/v1/prompts/?maxRating=teen&limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`
    await both(path, 'json')
    cursor = (await json(path)).nextCursor
  }
}
for (let id = 0; id <= 50; id++) for (const rating of ratings) await both(`/api/v1/prompts/${id}/?${rating}`, 'json')
await both('/api/v1/prompts/abc/', 'json')
await both('/api/v1/openapi.json', 'json')
await both('/api/me/', 'json')
await both('/api/me', 'text', {}, '/api/me without the slash')
await both('/api/me/', 'json', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"promptId":1}' }, 'POST /api/me signed out')
const api = compared - pages - 3

// --- signed in ---
const email = process.env.COMPARE_EMAIL
const password = process.env.COMPARE_PASSWORD
if (email && password) {
  const login = await fetch(`${oldBase}/api/customers/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const oldToken = ((await login.json()) as { token?: string }).token
  const { authenticate, createSession } = await import('@/lib/accounts')
  const { closeDb } = await import('@/db/client')
  const id = await authenticate(email, password, '127.0.0.1')
  if (!oldToken || id === null) throw new Error('Could not sign in to both builds')
  const newToken = (await createSession(id)).token
  await closeDb()

  const signedIn = async (path: string, kind: 'html' | 'json', init: RequestInit = {}, label = path) => {
    const send = (base: string, token: string) =>
      ask(base, path, { ...init, headers: { ...(init.headers as Record<string, string>), cookie: `customer_session=${token}` } })
    const [before, after] = await Promise.all([send(oldBase, oldToken), send(newBase, newToken)])
    report(`signed in: ${label}`, before, after, kind)
  }
  const post = (body: string) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body })

  await signedIn('/account/', 'html')
  await signedIn('/account/collection/', 'html')
  await signedIn('/api/me/', 'json')
  // 3 is not in the seeded collection: save it, look, then take it out again.
  for (const [body, label] of [['{"promptId":3}', 'save'], ['{"promptId":99999}', 'save a missing prompt'], ['{"promptId":"x"}', 'bad id'], ['nonsense', 'bad body']]) {
    await signedIn('/api/me/', 'json', post(body), `POST ${label}`)
  }
  await signedIn('/api/me/', 'json', {}, '/api/me after saving')
  await signedIn('/account/collection/', 'html', {}, '/account/collection/ after saving')
  await signedIn('/portrait-photography/realistic/golden-hour-portrait/', 'html')
  await signedIn('/api/me/', 'json', post('{"promptId":3}'), 'POST remove')
  await signedIn('/api/me/', 'json', {}, '/api/me after removing')
}

console.log(`compared ${compared}: ${pages} pages, 3 text files, ${api} API calls, ${compared - pages - 3 - api} signed-in checks`)
console.log(`statuses: ${[...statuses].sort().map(([status, total]) => `${status} x${total}`).join(', ')}`)
console.log(`differences: ${differences.length}`)
for (const difference of differences.slice(0, Number(process.env.COMPARE_SHOW ?? 40))) console.log(`\n${difference}`)
process.exit(differences.length === 0 ? 0 : 1)
