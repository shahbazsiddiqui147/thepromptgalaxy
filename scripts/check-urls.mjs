// Checks that a running copy of the site writes its own addresses correctly: every page in the
// sitemap names exactly its sitemap address as canonical, and no page address anywhere has lost
// its trailing slash. Reads only, so it is safe to run against the live site:
//
//   node scripts/check-urls.mjs https://thepromptgalaxy.com
import { pathToFileURL } from 'node:url'

const SITE = 'https://thepromptgalaxy.com'
// Not pages: assets, endpoints, the admin, and anything with a file extension.
const NOT_A_PAGE = /^\/(?:_next|api|admin)(?:\/|$)|\.[a-z0-9]+$/i
const MAX_PAGES = 1000

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replace(/&amp;/g, '&')
const tags = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[0])

/** The path of an address on this site, or null for anything else. */
function sitePath(address) {
  try {
    const url = new URL(address, `${SITE}/`)
    return url.origin === SITE ? url.pathname : null
  } catch {
    return null
  }
}

function structuredDataAddresses(value, found = []) {
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (['url', 'item', '@id', 'mainEntityOfPage'].includes(key) && typeof child === 'string') found.push(child)
      structuredDataAddresses(child, found)
    }
  }
  return found
}

/** Returns one line for each problem found on the copy of the site at `base`. */
export async function checkUrls(base) {
  const problems = []
  const get = (path) => fetch(new URL(path, base), { redirect: 'manual' })
  const checkSlash = (where, what, address) => {
    const path = sitePath(address)
    if (path !== null && !NOT_A_PAGE.test(path) && !path.endsWith('/')) problems.push(`${where}: ${what} has no trailing slash: ${address}`)
  }

  const sitemapXml = await (await get('/sitemap.xml')).text()
  const sitemap = new Map([...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => [sitePath(match[1]), match[1]]))
  if (sitemap.size === 0) problems.push('sitemap.xml lists no pages')
  for (const address of sitemap.values()) checkSlash('sitemap.xml', 'address', address)

  // The sitemap's pages, then every page they link to, so noindex pages are covered too.
  const queue = [...sitemap.keys()]
  const seen = new Set(queue)
  for (let i = 0; i < queue.length && i < MAX_PAGES; i++) {
    const path = queue[i]
    const listed = sitemap.get(path)
    const response = await get(path)
    if (response.status !== 200) {
      if (listed) problems.push(`${path}: answered ${response.status}`)
      continue
    }
    if (!response.headers.get('content-type')?.includes('text/html')) continue
    const html = await response.text()

    const canonicals = tags(html, /<link\s[^>]*rel="canonical"[^>]*>/g).map((tag) => attribute(tag, 'href'))
    const ogUrls = tags(html, /<meta\s[^>]*property="og:url"[^>]*>/g).map((tag) => attribute(tag, 'content'))
    if (listed) {
      if (canonicals.length === 0) problems.push(`${path}: canonical is missing`)
      else if (canonicals.length > 1) problems.push(`${path}: has ${canonicals.length} canonicals`)
      else if (canonicals[0] !== listed) problems.push(`${path}: canonical is ${canonicals[0]}`)
      if (ogUrls.length === 0) problems.push(`${path}: og:url is missing`)
      for (const ogUrl of ogUrls) if (ogUrl !== listed) problems.push(`${path}: og:url is ${ogUrl}`)
    } else {
      for (const canonical of canonicals) checkSlash(path, 'canonical', canonical)
      for (const ogUrl of ogUrls) checkSlash(path, 'og:url', ogUrl)
    }

    for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      for (const address of structuredDataAddresses(JSON.parse(json))) checkSlash(path, 'structured data address', address)
    }

    for (const tag of tags(html, /<a\s[^>]*>/g)) {
      const href = attribute(tag, 'href')
      const target = href && sitePath(href)
      if (!target || NOT_A_PAGE.test(target)) continue
      checkSlash(path, 'link', href)
      if (target.endsWith('/') && !seen.has(target)) {
        seen.add(target)
        queue.push(target)
      }
    }
  }

  const llms = await get('/llms.txt')
  if (llms.status === 200) {
    for (const [address] of (await llms.text()).matchAll(/https:\/\/thepromptgalaxy\.com[^)\s]*/g)) checkSlash('llms.txt', 'address', address)
  }

  for (let cursor = ''; cursor !== null; ) {
    const response = await get(`/api/v1/prompts/?limit=50${cursor && `&cursor=${encodeURIComponent(cursor)}`}`)
    if (response.status !== 200) {
      problems.push(`/api/v1/prompts/: answered ${response.status}`)
      break
    }
    const body = await response.json()
    for (const prompt of body.data) checkSlash('/api/v1/prompts/', 'webUrl', prompt.webUrl)
    cursor = body.nextCursor ?? null
  }

  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2]
  if (!base) {
    console.error('Usage: node scripts/check-urls.mjs <site address>')
    process.exit(2)
  }
  const problems = await checkUrls(base)
  for (const problem of problems) console.log(problem)
  console.log(problems.length === 0 ? 'OK: canonicals match the sitemap and no address has lost its slash' : `FAIL: ${problems.length} problem(s)`)
  process.exit(problems.length === 0 ? 0 : 1)
}
