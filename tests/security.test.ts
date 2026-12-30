import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest, type NextFetchEvent } from 'next/server.js'
import nextConfig from '../next.config'
import { proxy } from '../src/proxy'
import { atLeast } from '../src/lib/auth/floor'
import { hashPassword, needsRehash, verifyPassword } from '../src/lib/auth/password'
import { isPlainEmail, mailtoHref } from '../src/lib/email'
import { cleanText } from '../src/lib/text'
import { contentSecurityPolicy } from '../src/lib/security/csp'

test('ordinary addresses pass', () => {
  for (const email of ['ada@example.test', 'first.last+tag@mail.example.co.uk', "o'brien@example.ie", 'josé@exämple.de', 'a_b-c@sub-domain.example.org']) {
    assert.equal(isPlainEmail(email), true, email)
  }
})

test('nothing that can add recipients or headers to a reply passes', () => {
  const tricks = [
    'a@b.co?cc=someone%40else.example&body=hi', 'a@b.co?bcc=x@y.co', 'a@b.co&bcc=x', 'a@b.co,x@y.co', 'a@b.co;x@y.co',
    'a%0Abcc:x@b.co', 'a@b.co\r\nBcc: x@y.co', '<a@b.co>', '"a"@b.co', 'a@b.co#frag', 'a=b@b.co', 'a@b@c.co', 'a @b.co', 'a@localhost',
  ]
  for (const email of tricks) assert.equal(isPlainEmail(email), false, JSON.stringify(email))
})

test('a reply link is only made for a plain address, and is encoded', () => {
  assert.equal(mailtoHref('first+tag@example.test'), 'mailto:first%2Btag@example.test')
  assert.equal(mailtoHref('a@b.co?cc=x@y.co'), null)
})

test('control characters go, line breaks and tabs stay', () => {
  assert.equal(cleanText('a\u0000b\u0007c\u007f'), 'abc')
  assert.equal(cleanText('one\r\ntwo\tthree'), 'one\r\ntwo\tthree')
})

test('the content policy allows the media domain and nothing that was not asked for', () => {
  const policy = contentSecurityPolicy({ MEDIA_BASE_URL: 'https://media.example.test/x', NODE_ENV: 'production' })
  assert.match(policy, /default-src 'self'/)
  assert.match(policy, /img-src [^;]*https:\/\/media\.example\.test(;| )/)
  assert.match(policy, /frame-ancestors 'self'/)
  assert.match(policy, /object-src 'none'/)
  assert.match(policy, /base-uri 'self'/)
  assert.match(policy, /form-action 'self'/)
  assert.ok(!policy.includes('unsafe-eval'))
  assert.ok(!contentSecurityPolicy({ NODE_ENV: 'production' }).includes('undefined'))
})

test('pages get the policy, the admin included', () => {
  const event = { waitUntil: () => {} } as unknown as NextFetchEvent
  for (const path of ['/', '/admin/login/']) {
    const response = proxy(new NextRequest(`https://thepromptgalaxy.com${path}`), event)
    assert.match(response.headers.get('content-security-policy') ?? '', /frame-ancestors 'self'/, path)
  }
})

test('every response gets the fixed security headers', async () => {
  const rules = await nextConfig.headers!()
  const all = Object.fromEntries(rules.find((rule) => rule.source === '/:path*')!.headers.map((h) => [h.key, h.value]))
  assert.match(all['Strict-Transport-Security'], /max-age=31536000/)
  assert.equal(all['X-Content-Type-Options'], 'nosniff')
  assert.equal(all['X-Frame-Options'], 'SAMEORIGIN')
  assert.equal(all['Referrer-Policy'], 'strict-origin-when-cross-origin')
  for (const source of ['/api/:path*', '/admin/api/:path*']) {
    const api = rules.find((rule) => rule.source === source)!.headers
    assert.ok(api.some((h) => h.key === 'Content-Security-Policy' && h.value.includes("default-src 'none'")), source)
  }
})

test('a floor holds back both answers and errors', async () => {
  for (const work of [() => Promise.resolve(1), () => Promise.reject(new Error('no'))]) {
    const start = Date.now()
    await atLeast(120, work()).catch(() => {})
    assert.ok(Date.now() - start >= 115)
  }
})

test('new hashes cost more, and older ones still verify and are marked for re-hashing', async () => {
  const stored = await hashPassword('a long password here')
  assert.match(stored, /^scrypt\$32768\$8\$3\$/)
  assert.equal(await verifyPassword('a long password here', stored), true)
  assert.equal(needsRehash(stored), false)
  assert.equal(needsRehash('scrypt$16384$8$1$c2FsdA==$a2V5'), true)
  assert.equal(needsRehash('pbkdf2-sha256$25000$salt$ab'), true)
})
