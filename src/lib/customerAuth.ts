import { cookies } from 'next/headers'
import { customerForToken, type Customer } from './accounts'

// The visitor's own cookie. Admin sign-in uses a different one, so the two
// sessions never touch each other. It holds a random token; see ./accounts.
export const CUSTOMER_COOKIE_NAME = 'customer_session'

export async function getCurrentCustomer(): Promise<Customer | null> {
  const token = (await cookies()).get(CUSTOMER_COOKIE_NAME)?.value
  return token ? customerForToken(token) : null
}
