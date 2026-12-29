import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, before, beforeEach, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import * as auth from '@/lib/admin/auth'
import { openToken, sealToken, sessionSecret } from '@/lib/admin/cookie'
import { isSameOrigin } from '@/lib/admin/origin'
import { addressKey } from '@/lib/auth/address'
import { ADMIN_PASSWORD, seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
})

after(async () => {
  await closeDb()
  await db.drop()
})

beforeEach(async () => {
  auth.forgetAttempts()
  await db.pool.query('UPDATE cms.users SET failed_attempts = 0, locked_until = NULL')
})

const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 12, minutes))
const signIn = (password: string, now = at(0), address = '10.0.0.1', email = 'admin@example.test') =>
  auth.signIn(email, password, address, now)

test('a copied admin signs in with the old password, which is then re-hashed', async () => {
  assert.equal(await signIn(ADMIN_PASSWORD, at(0), '10.0.0.1', ' Admin@Example.test '), 1)
  const [row] = await rows<{ password_hash: string }>(db.pool, 'SELECT password_hash FROM cms.users WHERE id = 1')
  assert.match(row.password_hash, /^scrypt\$/)
  assert.equal(await signIn(ADMIN_PASSWORD), 1)
})

test('five wrong passwords lock that address out for ten minutes, even with the right one', async () => {
  for (let i = 0; i < 5; i++) assert.equal(await signIn('wrong'), null)
  assert.equal(await signIn(ADMIN_PASSWORD, at(9)), null)
  assert.equal(await signIn(ADMIN_PASSWORD, at(11)), 1)
})

test('four wrong passwords and then the right one still gets in, and the count starts again', async () => {
  for (let i = 0; i < 4; i++) await signIn('wrong')
  assert.equal(await signIn(ADMIN_PASSWORD), 1)
  for (let i = 0; i < 4; i++) await signIn('wrong')
  assert.equal(await signIn(ADMIN_PASSWORD), 1)
})

test('a stranger guessing at the address does not lock the owner out', async () => {
  for (let i = 0; i < 12; i++) assert.equal(await signIn('wrong', at(0), '10.6.6.6'), null)
  assert.equal(await signIn(ADMIN_PASSWORD, at(1), '10.6.6.6'), null)
  assert.equal(await signIn(ADMIN_PASSWORD, at(1), '10.0.0.1'), 1)
})

test('guesses sent all at once are counted too', async () => {
  await Promise.all(Array.from({ length: 12 }, (_, i) => signIn(`wrong-${i}`, at(0), '10.1.0.1')))
  assert.equal(await signIn(ADMIN_PASSWORD, at(1), '10.1.0.1'), null)
})

test('one IPv6 network counts as one address, so rotating within it gains nothing', () => {
  const key = (ip: string) => addressKey(new Headers({ 'x-forwarded-for': ip }))
  assert.equal(key('2001:db8:1:2::1'), key('2001:0db8:0001:0002:ffff:ffff:ffff:ffff'))
  assert.notEqual(key('2001:db8:1:2::1'), key('2001:db8:1:3::1'))
  assert.equal(key('::ffff:203.0.113.7'), key('203.0.113.7'))
  // Only the entry the proxy added is believed.
  assert.equal(key('198.51.100.1, 203.0.113.7'), key('203.0.113.7'))
})

test('one address is refused after twenty failures, others are not', async () => {
  for (let i = 0; i < 20; i++) await signIn('wrong', at(0), '10.9.9.9', `nobody-${i}@example.test`)
  assert.equal(await signIn(ADMIN_PASSWORD, at(1), '10.9.9.9'), null)
  assert.equal(await signIn(ADMIN_PASSWORD, at(1), '10.0.0.2'), 1)
  assert.equal(await signIn(ADMIN_PASSWORD, at(16), '10.9.9.9'), 1)
})

test('a session ends after two idle hours, or twelve hours however busy', async () => {
  const token = await auth.createAdminSession(1, at(0))
  assert.equal((await auth.userForToken(token, at(1)))?.email, 'admin@example.test')
  const idle = await auth.createAdminSession(1, at(0))
  assert.equal(await auth.userForToken(idle, at(121)), null)
  // Used every 100 minutes: alive, until the twelve hours are up.
  for (let minute = 100; minute <= 700; minute += 100) assert.ok(await auth.userForToken(token, at(minute)), `minute ${minute}`)
  assert.equal(await auth.userForToken(token, at(721)), null)
})

test('signing out and changing a password end sessions', async () => {
  const [a, b, c] = [await auth.createAdminSession(1), await auth.createAdminSession(1), await auth.createAdminSession(1)]
  await auth.endAdminSession(a)
  assert.equal(await auth.userForToken(a), null)
  await auth.endAdminSessions(1, c)
  assert.equal(await auth.userForToken(b), null)
  assert.ok(await auth.userForToken(c))
})

test('the database holds no usable token', async () => {
  const token = await auth.createAdminSession(1)
  const stored = await rows<{ token_hash: string }>(db.pool, 'SELECT token_hash FROM cms.user_sessions')
  assert.ok(stored.every((row) => row.token_hash !== token))
})

test('a cookie only opens with the secret it was sealed with', () => {
  const sealed = sealToken('abc', 'x'.repeat(32))
  assert.equal(openToken(sealed, 'x'.repeat(32)), 'abc')
  assert.equal(openToken(sealed, 'y'.repeat(32)), null)
  assert.equal(openToken('abc', 'x'.repeat(32)), null)
  assert.equal(openToken(`abd${sealed.slice(3)}`, 'x'.repeat(32)), null)
  delete process.env.SESSION_SECRET
  assert.throws(sessionSecret, /SESSION_SECRET/)
  process.env.SESSION_SECRET = 'short'
  assert.throws(sessionSecret, /SESSION_SECRET/)
})

test('writes are accepted only from this site', () => {
  const headers = (values: Record<string, string>) => new Headers(values)
  assert.ok(isSameOrigin(headers({ origin: 'https://thepromptgalaxy.com', host: 'thepromptgalaxy.com' })))
  assert.ok(isSameOrigin(headers({ origin: 'https://thepromptgalaxy.com', host: '10.0.0.5:3000', 'x-forwarded-host': 'thepromptgalaxy.com' })))
  assert.ok(!isSameOrigin(headers({ origin: 'https://evil.example', host: 'thepromptgalaxy.com' })))
  assert.ok(!isSameOrigin(headers({ host: 'thepromptgalaxy.com' })))
  assert.ok(!isSameOrigin(headers({ origin: 'null', host: 'thepromptgalaxy.com' })))
})

function reset(args: string[], input: string): Promise<{ code: number | null; output: string }> {
  const script = fileURLToPath(new URL('../../scripts/admin-password.mjs', import.meta.url))
  const child = spawn(process.execPath, [script, ...args], { env: { ...process.env, DATABASE_URI: db.url } })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  child.stdin.end(input)
  return new Promise((resolve) => child.on('close', (code) => resolve({ code, output })))
}

test('the reset script lifts a lockout, sets the password and ends its sessions', async () => {
  for (let i = 0; i < 5; i++) await signIn('wrong', new Date())
  const session = await auth.createAdminSession(1)

  const listed = await reset([], '')
  assert.equal(listed.code, 0)
  assert.match(listed.output, /admin@example\.test/)

  const mismatch = await reset(['admin@example.test'], 'brand-new-password\nsomething-else\n')
  assert.equal(mismatch.code, 1)
  const short = await reset(['admin@example.test'], 'short\nshort\n')
  assert.equal(short.code, 1)
  assert.equal((await reset(['nobody@example.test'], 'brand-new-password\nbrand-new-password\n')).code, 1)

  const done = await reset(['Admin@Example.test'], 'brand-new-password\nbrand-new-password\n')
  assert.equal(done.code, 0, done.output)
  assert.ok(!done.output.includes('brand-new-password'), 'the password must not be printed')
  assert.equal(await auth.userForToken(session), null)
  // From the same address that was locked out: a new password lifts the lock.
  assert.equal(await signIn('brand-new-password', new Date()), 1)
})
