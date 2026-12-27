import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botHitPayload, sendBotHit } from '../src/lib/analytics/bot-hit'
import { analyticsConfig, gtmSnippet } from '../src/lib/analytics/config'
import { eventFromTarget, track } from '../src/lib/analytics/events'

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
    track('tool_pick', {
      saga: {
        track: () => {
          throw new Error('broken')
        },
      },
    }),
  )
  assert.doesNotThrow(() => track('tool_pick', undefined))
})

test('only the four known events are read from a click', () => {
  const element = (value: string | null) => ({ closest: () => (value === null ? null : { getAttribute: () => value }) })
  for (const name of ['prompt_copy', 'tool_pick', 'save_click', 'compare_open']) assert.equal(eventFromTarget(element(name)), name)
  assert.equal(eventFromTarget(element('something_else')), null)
  assert.equal(eventFromTarget(element(null)), null)
  assert.equal(eventFromTarget(null), null)
  assert.equal(eventFromTarget({}), null)
})
