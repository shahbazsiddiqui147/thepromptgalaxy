import assert from 'node:assert/strict'
import { scryptSync } from 'node:crypto'
import { after, before, test } from 'node:test'
import { inspect } from 'node:util'
import { closeDb, getDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { customers } from '@/db/schema'
import * as accounts from '@/lib/accounts'
import * as auth from '@/lib/admin/auth'
import { SIGN_IN_FLOOR_MS } from '@/lib/auth/floor'
import { receiveContact } from '@/lib/forms/contact'
import { FormError } from '@/lib/forms/guard'
import { registerCustomer } from '@/lib/signup'
import { CUSTOMER_PASSWORD, seedPayload } from './fixtures'
import { createTestDatabase, rows } from './helpers'

let db: Awaited<ReturnType<typeof createTestDatabase>>

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
  process.env.SESSION_SECRET = 's'.repeat(40)
})

after(async () => {
  await closeDb()
  await db.drop()
})

const count = async (sql: string) => (await rows<{ n: number }>(db.pool, `SELECT count(*)::int AS n FROM cms.${sql}`))[0].n
const signup = (over: Record<string, string | undefined> = {}, address = '198.51.100.1') =>
  registerCustomer({ name: 'Ada', email: `u${Math.random().toString(36).slice(2)}@example.test`, password: 'long-enough-password', ...over }, address)

test('a database error carries its code, never the values', async () => {
  const insert = getDb().insert(customers).values({ name: 'secret-name\u0000', email: 'secret@example.test', passwordHash: 'secret-hash' })
  await assert.rejects(Promise.resolve(insert), (error: Error & { code?: string }) => {
    assert.equal(error.code, '22021')
    const everything = inspect(error, { depth: 10, showHidden: true })
    for (const value of ['secret-name', 'secret@example.test', 'secret-hash']) assert.ok(!everything.includes(value), value)
    return true
  })
})

test('a duplicate still reports which rule it broke', async () => {
  const twice = () => Promise.resolve(getDb().insert(customers).values({ name: 'D', email: 'dup@example.test', passwordHash: 'x' }))
  await twice()
  await assert.rejects(twice(), (error: Error & { code?: string; constraint?: string }) => error.code === '23505' && Boolean(error.constraint))
})

test('sign-up allows five an hour from one address', async () => {
  for (let i = 0; i < 5; i++) assert.ok('id' in (await signup({}, '198.51.100.7')))
  assert.deepEqual(await signup({}, '198.51.100.7'), { error: 'too_many' })
  assert.ok('id' in (await signup({}, '198.51.100.8')))
})

test('every sign-up field has a maximum length', async () => {
  const before = await count('customers')
  for (const over of [{ name: 'n'.repeat(101) }, { email: `${'e'.repeat(250)}@example.test` }, { password: 'p'.repeat(201) }]) {
    assert.deepEqual(await signup(over), { error: 'too_long' }, Object.keys(over)[0])
  }
  assert.equal(await count('customers'), before)
})

test('sign-up refuses trick addresses, fills from scripts, and drops control characters', async () => {
  const before = await count('customers')
  assert.deepEqual(await signup({ email: 'a@b.co?bcc=x@y.co' }), { error: 'invalid_email' })
  assert.deepEqual(await signup({ company_fax: '555' }), { error: 'bot' })
  assert.equal(await count('customers'), before)
  const made = await signup({ name: 'Ad\u0000a', email: 'nul@example.test' }, '198.51.100.9')
  assert.ok('id' in made)
  assert.equal(await count(`customers WHERE name = 'Ada' AND email = 'nul@example.test'`), 1)
})

const timed = async (work: () => Promise<unknown>) => {
  const start = performance.now()
  await work()
  return performance.now() - start
}
const alike = (times: Record<string, number>) => {
  const all = Object.values(times)
  const shown = JSON.stringify(times, (_, v) => (typeof v === 'number' ? Math.round(v) : v))
  assert.ok(Math.min(...all) >= SIGN_IN_FLOOR_MS - 20, `too quick: ${shown}`)
  assert.ok(Math.max(...all) - Math.min(...all) < 150, `tell-tale difference: ${shown}`)
}

test('a visitor sign-in takes as long whether the account exists, is locked or is not there', async () => {
  const guess = (email: string, address: string) => () => accounts.authenticate(email, 'wrong-password', address)
  const unknown = await timed(guess('nobody@example.test', '198.51.100.20'))
  const wrong = await timed(guess('cust@example.test', '198.51.100.20'))
  for (let i = 0; i < 5; i++) await accounts.authenticate('cust@example.test', 'wrong-password', '198.51.100.21')
  const locked = await timed(guess('cust@example.test', '198.51.100.21'))
  alike({ unknown, wrong, locked })
  // A success says the account exists anyway, so it only must not come back early.
  // It can take longer: the copied account's password is re-hashed on the way.
  const right = await timed(() => accounts.authenticate('cust@example.test', CUSTOMER_PASSWORD, '198.51.100.22'))
  assert.ok(right >= SIGN_IN_FLOOR_MS - 20, `too quick: ${Math.round(right)}`)
})

test('an admin sign-in takes as long whether the account exists or is locked', async () => {
  const guess = (email: string, address: string) => () => auth.signIn(email, 'wrong-password', address)
  const unknown = await timed(guess('nobody@example.test', '198.51.100.30'))
  const wrong = await timed(guess('admin@example.test', '198.51.100.30'))
  for (let i = 0; i < 5; i++) await auth.signIn('admin@example.test', 'wrong-password', '198.51.100.31')
  const locked = await timed(guess('admin@example.test', '198.51.100.31'))
  alike({ unknown, wrong, locked })
})

test('a password stored at the old cost is re-hashed at the next sign-in', async () => {
  const salt = Buffer.from('0123456789abcdef')
  const old = `scrypt$16384$8$1$${salt.toString('base64')}$${scryptSync('an-older-password', salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64')}`
  await db.pool.query(`UPDATE cms.customers SET password_hash = $1 WHERE email = 'nul@example.test'`, [old])
  assert.ok(await accounts.authenticate('nul@example.test', 'an-older-password', '198.51.100.40'))
  const [{ password_hash }] = await rows<{ password_hash: string }>(db.pool, `SELECT password_hash FROM cms.customers WHERE email = 'nul@example.test'`)
  assert.match(password_hash, /^scrypt\$32768\$8\$3\$/)
})

test('unread contact messages are capped, whoever sends them', async () => {
  await db.pool.query(`INSERT INTO cms.contact_messages (name, email, reason, message, state, created_at)
    SELECT 'n', 'n@example.test', 'General', 'm', 'new', now() FROM generate_series(1, 500)`)
  const send = (address: string, over: Record<string, string> = {}) =>
    receiveContact({ name: 'Ada', email: 'ada@example.test', reason: 'General', message: 'Hi', elapsed: '8000', ...over }, address)
  await assert.rejects(send('198.51.100.50'), (error) => error instanceof FormError && /not taking messages/.test(error.message))
  await db.pool.query(`UPDATE cms.contact_messages SET state = 'read' WHERE id = (SELECT min(id) FROM cms.contact_messages)`)
  await send('198.51.100.50', { name: 'A\u0000da', message: 'Hello\u0000 there' })
  assert.equal(await count(`contact_messages WHERE name = 'Ada' AND message = 'Hello there'`), 1)
})

test('a contact address that would add hidden recipients is refused', async () => {
  await assert.rejects(
    receiveContact({ name: 'Ada', email: 'a@b.co?cc=someone%40else.example&body=hi', reason: 'General', message: 'Hi', elapsed: '8000' }, '198.51.100.51'),
    (error) => error instanceof FormError && /email address/.test(error.message),
  )
})
