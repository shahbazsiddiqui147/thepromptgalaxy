import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { checkUrls } from '../scripts/check-urls.mjs'

const SITE = 'https://thepromptgalaxy.com'

const page = ({ canonical, ogUrl = canonical, jsonLd, links = [] }: { canonical?: string; ogUrl?: string; jsonLd?: object; links?: string[] }) =>
  `<html><head>${canonical ? `<link rel="canonical" href="${canonical}"/>` : ''}${ogUrl ? `<meta property="og:url" content="${ogUrl}"/>` : ''}${
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''
  }</head><body>${links.map((href) => `<a class="x" href="${href}">go</a>`).join('')}</body></html>`

/** A small stand-in for the site. `pages` maps a path to its HTML or other text. */
async function problemsFor(sitemap: string[], pages: Record<string, string>): Promise<string[]> {
  const server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://x').pathname
    if (path === '/sitemap.xml') return void response.end(sitemap.map((url) => `<url><loc>${url}</loc></url>`).join(''))
    if (path === '/llms.txt') return void response.end(pages[path] ?? '')
    if (path === '/api/v1/prompts/') return void response.end(pages[path] ?? '{"data":[],"nextCursor":null}')
    if (!(path in pages)) return void response.writeHead(404).end()
    response.writeHead(200, { 'content-type': 'text/html' }).end(pages[path])
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    return await checkUrls(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  } finally {
    server.close()
  }
}

test('a site that writes every address in full has no problems', async () => {
  const problems = await problemsFor([`${SITE}/`, `${SITE}/about/`], {
    '/': page({ canonical: `${SITE}/`, links: ['/about/', '/search/?q=a', '/#categories', 'https://example.com/x', 'mailto:a@example.test', '/favicon.ico'] }),
    '/about/': page({ canonical: `${SITE}/about/`, jsonLd: { '@id': `${SITE}/about/#page`, url: `${SITE}/about/` } }),
    '/search/': page({ canonical: `${SITE}/search/` }),
    '/llms.txt': `- [About](${SITE}/about/)\nFull list: ${SITE}/sitemap.xml`,
    '/api/v1/prompts/': JSON.stringify({ data: [{ webUrl: `${SITE}/about/` }], nextCursor: null }),
  })
  assert.deepEqual(problems, [])
})

test('a canonical that differs from the sitemap address is reported, slash or no slash', async () => {
  const problems = await problemsFor([`${SITE}/about/`, `${SITE}/contact/`, `${SITE}/privacy/`], {
    '/about/': page({ canonical: `${SITE}/about`, ogUrl: `${SITE}/about/` }),
    '/contact/': page({ canonical: `${SITE}/contact-us/`, ogUrl: `${SITE}/contact/` }),
    '/privacy/': page({ ogUrl: `${SITE}/privacy/` }),
  })
  assert.equal(problems.length, 3, problems.join('\n'))
  assert.match(problems.join('\n'), /\/about\/: canonical is https:\/\/thepromptgalaxy\.com\/about$/m)
  assert.match(problems.join('\n'), /\/contact\/: canonical is https:\/\/thepromptgalaxy\.com\/contact-us\/$/m)
  assert.match(problems.join('\n'), /\/privacy\/: canonical is missing$/m)
})

test('a sitemap page without og:url is reported', async () => {
  const problems = await problemsFor([`${SITE}/`], { '/': `<link rel="canonical" href="${SITE}/"/>` })
  assert.deepEqual(problems, ['/: og:url is missing'])
})

test('a lost slash is reported in structured data, og:url, links, llms.txt, the API and pages outside the sitemap', async () => {
  const problems = await problemsFor([`${SITE}/`], {
    '/': page({ canonical: `${SITE}/`, ogUrl: `${SITE}/home`, jsonLd: { '@graph': [{ itemListElement: [{ item: `${SITE}/tool` }] }] }, links: ['/search/', '/login', `${SITE}/style?sort=new`] }),
    '/search/': page({ canonical: `${SITE}/search` }),
    '/llms.txt': `- [About](${SITE}/about)`,
    '/api/v1/prompts/': JSON.stringify({ data: [{ webUrl: `${SITE}/portrait/retro/ten` }], nextCursor: null }),
  })
  const report = problems.join('\n')
  for (const address of ['/tool', '/login', '/style?sort=new', '/home', '/search', '/about', '/portrait/retro/ten']) {
    assert.ok(problems.some((problem) => problem.endsWith(`thepromptgalaxy.com${address}`) || problem.endsWith(` ${address}`)), `${address} not reported:\n${report}`)
  }
})

test('a sitemap page that does not answer 200, and an empty sitemap, are reported', async () => {
  assert.match((await problemsFor([`${SITE}/gone/`], {})).join('\n'), /\/gone\/: answered 404/)
  assert.match((await problemsFor([], {})).join('\n'), /sitemap\.xml lists no pages/)
})
