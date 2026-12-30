import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server.js'
import { NextRequest, type NextFetchEvent } from 'next/server.js'
import { config, proxy } from '../src/proxy'

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, url })

test('the crawler reporter runs on public addresses', () => {
  for (const url of ['/', '/llms.txt', '/robots.txt', '/sitemap.xml', '/retro/80s-90s-flash/y2k-digicam-flash-candid/', '/tool/chatgpt/', '/privacy/', '/apiary/', '/administration-tips/']) {
    assert.equal(runs(url), true, url)
  }
})

// Admin pages pass through for their security policy; tests below show they are never reported.
test('it stays off the API and build files', () => {
  for (const url of ['/api/me/', '/api/v1/prompts/', '/admin/api/upload/', '/_next/static/chunks/a.js', '/_next/image', '/favicon.ico']) {
    assert.equal(runs(url), false, url)
  }
})

const request = (userAgent: string) => new NextRequest('https://thepromptgalaxy.com/llms.txt', { headers: { 'user-agent': userAgent } })

test('a crawler report goes to waitUntil, so the response does not wait for it', (t) => {
  process.env.NEXT_PUBLIC_FLOWETRA_SITE_KEY = '0123456789abcdef0123456789abcdef'
  let finished = false
  t.mock.method(globalThis, 'fetch', () => new Promise<Response>((resolve) => setTimeout(() => { finished = true; resolve(new Response(null, { status: 204 })) }, 50)))
  const waited: Promise<unknown>[] = []
  const response = proxy(request('GPTBot/1.2'), { waitUntil: (p: Promise<unknown>) => void waited.push(p) } as unknown as NextFetchEvent)
  assert.equal(response.headers.get('x-middleware-next'), '1')
  assert.equal(waited.length, 1)
  assert.equal(finished, false)
  return waited[0].then(() => assert.equal(finished, true))
})

test('a person, or an unset key, sends nothing', (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }))
  const event = { waitUntil: () => assert.fail('nothing to wait for') } as unknown as NextFetchEvent
  proxy(request('Mozilla/5.0 Chrome/140.0'), event)
  delete process.env.NEXT_PUBLIC_FLOWETRA_SITE_KEY
  proxy(request('GPTBot/1.2'), event)
  assert.equal(send.mock.callCount(), 0)
})

test('a crawler on an admin page is not reported', (t) => {
  process.env.NEXT_PUBLIC_FLOWETRA_SITE_KEY = '0123456789abcdef0123456789abcdef'
  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }))
  const event = { waitUntil: () => assert.fail('nothing to wait for') } as unknown as NextFetchEvent
  for (const path of ['/admin/', '/admin/login/', '/dashboard/']) {
    proxy(new NextRequest(`https://thepromptgalaxy.com${path}`, { headers: { 'user-agent': 'GPTBot/1.2' } }), event)
  }
  delete process.env.NEXT_PUBLIC_FLOWETRA_SITE_KEY
  assert.equal(send.mock.callCount(), 0)
})

test('a rehearsal copy asks search engines to stay away, the real site does not', () => {
  const event = { waitUntil: () => {} } as unknown as NextFetchEvent
  assert.equal(proxy(request('Mozilla/5.0'), event).headers.get('x-robots-tag'), null)
  process.env.SITE_NOINDEX = 'true'
  try {
    assert.equal(proxy(request('Mozilla/5.0'), event).headers.get('x-robots-tag'), 'noindex, nofollow')
  } finally {
    delete process.env.SITE_NOINDEX
  }
})
