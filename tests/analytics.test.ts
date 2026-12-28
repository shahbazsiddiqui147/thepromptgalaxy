import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botHitPayload, sendBotHit } from '../src/lib/analytics/bot-hit'
import { analyticsConfig, gtmSnippet } from '../src/lib/analytics/config'
import { applyConsent, clearGoogleCookies, storedConsent } from '../src/lib/analytics/consent'
import { eventFromTarget, toolPickEvent, track } from '../src/lib/analytics/events'

const KEY = '0123456789abcdef0123456789abcdef'
const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot'
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'

test('analytics stays off when the variables are unset or blank', () => {
  assert.deepEqual(analyticsConfig({}), { flowetraKey: null, gtmId: null })
  assert.deepEqual(analyticsConfig({ NEXT_PUBLIC_FLOWETRA_SITE_KEY: '  ', NEXT_PUBLIC_GTM_ID: '' }), { flowetraKey: null, gtmId: null })
})

test('valid values are read and trimmed', () => {
  assert.deepEqual(analyticsConfig({ NEXT_PUBLIC_FLOWETRA_SITE_KEY: ` ${KEY} `, NEXT_PUBLIC_GTM_ID: 'GTM-ABC1234' }), { flowetraKey: KEY, gtmId: 'GTM-ABC1234' })
})

test('a malformed value is ignored rather than written into the page', () => {
  assert.deepEqual(analyticsConfig({ NEXT_PUBLIC_FLOWETRA_SITE_KEY: 'a"><script>', NEXT_PUBLIC_GTM_ID: "GTM-X');alert(1)//" }), { flowetraKey: null, gtmId: null })
})

test('the GTM snippet loads the given container', () => {
  assert.match(gtmSnippet('GTM-ABC1234'), /googletagmanager\.com\/gtm\.js\?id=/)
  assert.match(gtmSnippet('GTM-ABC1234'), /'dataLayer','GTM-ABC1234'\)/)
})

test('a known crawler is reported with its path and first forwarded address', () => {
  const headers = new Headers({ 'user-agent': GPTBOT, 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })
  assert.deepEqual(botHitPayload(KEY, '/llms.txt?x=1', headers), { siteKey: KEY, path: '/llms.txt?x=1', userAgent: GPTBOT, ip: '203.0.113.7' })
})

test('a person is never reported, and nothing is reported without a key', () => {
  assert.equal(botHitPayload(KEY, '/', new Headers({ 'user-agent': CHROME, 'x-forwarded-for': '203.0.113.7' })), null)
  assert.equal(botHitPayload(KEY, '/', new Headers()), null)
  assert.equal(botHitPayload(null, '/', new Headers({ 'user-agent': GPTBOT })), null)
})

test('very long values are cut to what the collector accepts', () => {
  const payload = botHitPayload(KEY, `/${'a'.repeat(5000)}`, new Headers({ 'user-agent': `GPTBot ${'b'.repeat(3000)}` }))
  assert.ok(payload)
  assert.equal(payload.path.length, 2048)
  assert.equal(payload.userAgent.length, 1024)
  assert.ok(JSON.stringify(payload).length <= 4096)
})

test('the report is posted as JSON to Flowetra', async () => {
  const calls: { url: string; init: RequestInit }[] = []
  const payload = { siteKey: KEY, path: '/', userAgent: GPTBOT, ip: '' }
  await sendBotHit(payload, async (url, init) => {
    calls.push({ url: String(url), init: init! })
    return new Response(null, { status: 204 })
  })
  assert.equal(calls[0].url, 'https://flowetra.com/api/bot-hit')
  assert.equal(calls[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), payload)
  assert.ok(calls[0].init.signal, 'a slow collector must not hold the request open forever')
})

test('a failing collector is swallowed', async () => {
  await assert.doesNotReject(async () => {
    await sendBotHit({ siteKey: KEY, path: '/', userAgent: GPTBOT, ip: '' }, async () => {
      throw new Error('offline')
    })
  })
})

test('an event queues until the tracker has loaded, then calls it', () => {
  const early: { saga?: { q?: unknown[]; track?: (name: string) => void } } = {}
  track('prompt_copy', early)
  assert.deepEqual(early.saga?.q, [['prompt_copy']])

  const seen: string[] = []
  track('save_click', { saga: { track: (name) => seen.push(name) } })
  assert.deepEqual(seen, ['save_click'])
})

test('tracking never throws into the page', () => {
  assert.doesNotThrow(() =>
    track('tool_pick_chatgpt', {
      saga: {
        track: () => {
          throw new Error('broken')
        },
      },
    }),
  )
  assert.doesNotThrow(() => track('tool_pick_chatgpt', undefined))
})

const element = (value: string | null) => ({ closest: () => (value === null ? null : { getAttribute: () => value }) })

test('only the known events are read from a click', () => {
  for (const name of ['prompt_copy', 'save_click', 'compare_open', 'tool_pick_chatgpt', 'tool_pick_nano-banana']) assert.equal(eventFromTarget(element(name)), name)
  for (const name of ['something_else', 'tool_pick', 'tool_pick_', 'tool_pick_Bad Slug', `tool_pick_${'a'.repeat(80)}`]) assert.equal(eventFromTarget(element(name)), null, name)
  assert.equal(eventFromTarget(element(null)), null)
  assert.equal(eventFromTarget(null), null)
  assert.equal(eventFromTarget({}), null)
})

test('the tool event carries the slug, within what Flowetra accepts', () => {
  assert.equal(toolPickEvent('chatgpt'), 'tool_pick_chatgpt')
  assert.equal(toolPickEvent('midjourney'), 'tool_pick_midjourney')
  assert.equal(toolPickEvent(''), undefined)
  assert.equal(toolPickEvent(null), undefined)
  const long = toolPickEvent('x'.repeat(200))!
  assert.equal(long.length, 80)
  assert.equal(eventFromTarget(element(long)), long)
})

// Runs the head snippet the way a browser would and returns what it pushed.
const runSnippet = (stored: string | null) => {
  const window: { dataLayer?: unknown[] } = {}
  const scripts: { src?: string }[] = []
  const first = { parentNode: { insertBefore: (node: { src?: string }) => scripts.push(node) } }
  const document = { getElementsByTagName: () => [first], createElement: () => ({}) }
  const localStorage = { getItem: () => stored }
  new Function('window', 'document', 'localStorage', `with (window) { ${gtmSnippet('GTM-ABC1234').replaceAll('dataLayer.push', 'window.dataLayer.push')} }`)(window, document, localStorage)
  const entries = window.dataLayer!.map((entry) => ('length' in (entry as object) ? Array.from(entry as ArrayLike<unknown>) : entry))
  return { entries, scripts }
}
const DENIED = { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }
const GRANTED = { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' }

test('consent is denied by default, before the container is loaded', () => {
  const { entries, scripts } = runSnippet(null)
  assert.deepEqual(entries[0], ['consent', 'default', DENIED])
  assert.equal((entries[1] as { event?: string }).event, 'gtm.js')
  assert.equal(entries.length, 2)
  assert.match(scripts[0].src!, /gtm\.js\?id=GTM-ABC1234/)
})

test('a visitor who accepted earlier is granted before the container is loaded', () => {
  const { entries } = runSnippet('granted')
  assert.deepEqual(entries.slice(0, 2), [['consent', 'default', DENIED], ['consent', 'update', GRANTED]])
  assert.equal(runSnippet('denied').entries.length, 2)
})

test('a choice is stored and passed to Google', () => {
  const saved: Record<string, string> = {}
  const sent: unknown[][] = []
  const host = { localStorage: { getItem: (k: string) => saved[k] ?? null, setItem: (k: string, v: string) => void (saved[k] = v) }, gtag: (...args: unknown[]) => void sent.push(args), document: { cookie: '' }, location: { hostname: 'localhost' } }
  assert.equal(storedConsent(host), null)
  applyConsent('granted', host)
  assert.equal(storedConsent(host), 'granted')
  applyConsent('denied', host)
  assert.equal(storedConsent(host), 'denied')
  assert.deepEqual(sent, [['consent', 'update', GRANTED], ['consent', 'update', DENIED]])
})

test('blocked storage does not break the page', () => {
  const broken = { localStorage: { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }, document: { cookie: '' }, location: { hostname: 'localhost' } }
  assert.equal(storedConsent(broken), null)
  assert.doesNotThrow(() => applyConsent('granted', broken))
})

test('declining removes Google cookies and leaves the others', () => {
  const written: string[] = []
  const document = {
    get cookie() { return '_ga=GA1.1.1; _ga_01MXNRVNZE=GS1; _gcl_au=1; payload-token=keep' },
    set cookie(value: string) { written.push(value) },
  }
  clearGoogleCookies(document, 'www.thepromptgalaxy.com')
  for (const name of ['_ga', '_ga_01MXNRVNZE', '_gcl_au']) {
    assert.ok(written.some((w) => w.startsWith(`${name}=;`) && w.includes('domain=.thepromptgalaxy.com')), name)
  }
  assert.ok(written.every((w) => !w.startsWith('payload-token') && w.includes('Max-Age=0')))
})
