import { pbkdf2, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

const N = 16384
const R = 8
const P = 1
const KEY_LENGTH = 64

function scryptAsync(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => (error ? reject(error) : resolve(key)))
  })
}

function pbkdf2Async(password: string, salt: string, iterations: number, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    pbkdf2(password, salt, iterations, keyLength, 'sha256', (error, key) => (error ? reject(error) : resolve(key)))
  })
}

const matches = (key: Buffer, expected: Buffer) => key.length === expected.length && timingSafeEqual(key, expected)

/** Format: scrypt$N$r$p$saltBase64$keyBase64 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, KEY_LENGTH, { N, r: R, p: P })
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`
}

/**
 * Also accepts `pbkdf2-sha256$iterations$salt$hashHex`, the form accounts copied
 * from Payload arrive in, so nobody has to reset a password. Payload used the
 * salt's hex text itself as the salt. Sign-in re-hashes these with scrypt.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')

  if (parts[0] === 'scrypt' && parts.length === 6) {
    const [, n, r, p, saltBase64, keyBase64] = parts
    const expected = Buffer.from(keyBase64, 'base64')
    if (expected.length === 0) return false
    const salt = Buffer.from(saltBase64, 'base64')
    return matches(await scryptAsync(password, salt, expected.length, { N: Number(n), r: Number(r), p: Number(p) }), expected)
  }

  if (parts[0] === 'pbkdf2-sha256' && parts.length === 4) {
    const [, iterations, salt, hashHex] = parts
    const rounds = Number(iterations)
    const expected = Buffer.from(hashHex, 'hex')
    if (!Number.isInteger(rounds) || rounds < 1 || !salt || expected.length === 0) return false
    return matches(await pbkdf2Async(password, salt, rounds, expected.length), expected)
  }

  return false
}
