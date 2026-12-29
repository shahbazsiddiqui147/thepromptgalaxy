/** The admin cookie's value: the session token, signed with SESSION_SECRET. */
import { createHmac, timingSafeEqual } from 'node:crypto'

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters (openssl rand -hex 32)')
  }
  return secret
}

const sign = (token: string, secret: string) => createHmac('sha256', secret).update(token).digest('base64url')

export const sealToken = (token: string, secret: string) => `${token}.${sign(token, secret)}`

export function openToken(value: string, secret: string): string | null {
  const [token, signature, extra] = value.split('.')
  if (!token || !signature || extra !== undefined) return null
  const expected = Buffer.from(sign(token, secret))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected) ? token : null
}
