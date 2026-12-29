import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import * as accounts from '@/lib/accounts'
import { CUSTOMER_PASSWORD, seedPayload } from './fixtures'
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

const hashOf = async (email: string) =>
  (await rows<{ password_hash: string }>(db.pool, 'SELECT password_hash FROM cms.customers WHERE email = $1', [email]))[0].password_hash

test('a copied account signs in with its old password, which is then re-hashed', async () => {
  assert.match(await hashOf('cust@example.test'), /^pbkdf2-sha256\$/)
  const id = await accounts.authenticate(' Cust@Example.test ', CUSTOMER_PASSWORD)
  assert.equal(id, 7)
  assert.match(await hashOf('cust@example.test'), /^scrypt\$/)
  assert.equal(await accounts.authenticate('cust@example.test', CUSTOMER_PASSWORD), 7)
})

test('a new account can sign up once', async () => {
  const id = await accounts.createCustomer('New', 'New@Example.test', 'long-enough-password')
  assert.ok(id && id > 7)
  assert.equal(await accounts.createCustomer('Again', 'new@example.test', 'another-password'), null)
  assert.equal(await accounts.authenticate('new@example.test', 'long-enough-password'), id)
})

test('a wrong password or unknown address is refused', async () => {
  assert.equal(await accounts.authenticate('cust@example.test', 'wrong'), null)
  assert.equal(await accounts.authenticate('nobody@example.test', 'wrong'), null)
})

test('five wrong passwords lock the account for ten minutes', async () => {
  await accounts.createCustomer('Lock', 'lock@example.test', 'the-right-password')
  const start = new Date('2026-05-01T12:00:00Z')
  for (let i = 0; i < 5; i++) assert.equal(await accounts.authenticate('lock@example.test', 'nope', start), null)
  assert.equal(await accounts.authenticate('lock@example.test', 'the-right-password', new Date('2026-05-01T12:09:00Z')), null)
  assert.ok(await accounts.authenticate('lock@example.test', 'the-right-password', new Date('2026-05-01T12:11:00Z')))
})

test('a success clears the failures', async () => {
  await accounts.createCustomer('Slip', 'slip@example.test', 'the-right-password')
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) await accounts.authenticate('slip@example.test', 'nope')
    assert.ok(await accounts.authenticate('slip@example.test', 'the-right-password'))
  }
})

test('a session lasts two hours, is stored hashed and ends at sign-out', async () => {
  const now = new Date('2026-05-01T12:00:00Z')
  const { token, expiresAt } = await accounts.createSession(7, now)
  assert.equal(expiresAt.toISOString(), '2026-05-01T14:00:00.000Z')
  const stored = await rows<{ token_hash: string }>(db.pool, 'SELECT token_hash FROM cms.customer_sessions')
  assert.ok(stored.every((row) => row.token_hash !== token))
  assert.equal((await accounts.customerForToken(token, new Date('2026-05-01T13:59:00Z')))?.email, 'cust@example.test')
  assert.equal(await accounts.customerForToken(token, new Date('2026-05-01T14:00:01Z')), null)
  assert.equal(await accounts.customerForToken('made-up', now), null)
  await accounts.endSession(token)
  assert.equal(await accounts.customerForToken(token, now), null)
})

test('saving keeps the order, toggles off and rejects a prompt that does not exist', async () => {
  assert.deepEqual(await accounts.savedPromptIds(7), [11, 10])
  assert.equal(await accounts.toggleSaved(7, 11), 'removed')
  assert.equal(await accounts.toggleSaved(7, 11), 'saved')
  assert.deepEqual(await accounts.savedPromptIds(7), [10, 11])
  assert.equal(await accounts.toggleSaved(7, 999), 'not_found')
  assert.deepEqual(await accounts.savedPromptIds(7), [10, 11])
})
