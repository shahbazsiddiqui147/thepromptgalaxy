/** Creating a visitor account: the checks and the limit. No Next imports, so tests can call it. */
import { createCustomer } from './accounts'
import { createLimiter } from './auth/attempts'
import { isPlainEmail } from './email'
import { EMAIL_MAX, HONEYPOT, NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from './forms/fields'
import { cleanText } from './text'

export type SignupError = 'bot' | 'missing_fields' | 'too_long' | 'invalid_email' | 'weak_password' | 'too_many' | 'email_taken'

// New accounts, and tries at taken addresses, from one address in an hour.
const perAddress = createLimiter(5, 60 * 60_000)

export async function registerCustomer(
  fields: Record<string, string | undefined>,
  address: string,
): Promise<{ id: number } | { error: SignupError }> {
  if (fields[HONEYPOT]) return { error: 'bot' }

  const name = cleanText(fields.name ?? '').trim()
  const email = (fields.email ?? '').trim().toLowerCase()
  const password = fields.password ?? ''

  if (!name || !email || !password) return { error: 'missing_fields' }
  if (name.length > NAME_MAX || email.length > EMAIL_MAX || password.length > PASSWORD_MAX) return { error: 'too_long' }
  if (!isPlainEmail(email)) return { error: 'invalid_email' }
  if (password.length < PASSWORD_MIN) return { error: 'weak_password' }
  if (!perAddress.take(address)) return { error: 'too_many' }

  const id = await createCustomer(name, email, password)
  return id === null ? { error: 'email_taken' } : { id }
}
