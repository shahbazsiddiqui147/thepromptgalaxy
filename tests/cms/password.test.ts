import assert from 'node:assert/strict'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../../src/lib/auth/password'

/** What Payload 3 stores: PBKDF2-SHA256, 25000 rounds, 512 bytes, with the salt's hex text as the salt. */
const payloadStyle = (password: string) => {
  const salt = randomBytes(32).toString('hex')
  return `pbkdf2-sha256$25000$${salt}$${pbkdf2Sync(password, salt, 25000, 512, 'sha256').toString('hex')}`
}

test('a new hash verifies with the same password only', async () => {
  const stored = await hashPassword('correct horse battery')
  assert.match(stored, /^scrypt\$32768\$8\$3\$/)
  assert.equal(await verifyPassword('correct horse battery', stored), true)
  assert.equal(await verifyPassword('correct horse batterY', stored), false)
})

test('a password set in Payload still verifies', async () => {
  const stored = payloadStyle('old payload password')
  assert.equal(await verifyPassword('old payload password', stored), true)
  assert.equal(await verifyPassword('old payload passwore', stored), false)
})

test('a damaged or unknown hash never verifies', async () => {
  for (const stored of ['', 'x', 'scrypt$1$2', 'pbkdf2-sha256$25000$salt$', 'pbkdf2-sha256$0$salt$abcd', 'md5$a$b']) {
    assert.equal(await verifyPassword('anything', stored), false, stored)
  }
})
