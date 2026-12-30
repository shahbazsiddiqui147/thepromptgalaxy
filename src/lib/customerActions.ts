'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { authenticate, createSession, endSession, SESSION_SECONDS } from '@/lib/accounts'
import { addressKey } from '@/lib/auth/address'
import { CUSTOMER_COOKIE_NAME } from '@/lib/customerAuth'
import { EMAIL_MAX } from '@/lib/forms/fields'
import { registerCustomer } from '@/lib/signup'

// Far longer than any real password, and short enough to be cheap to refuse.
const LOGIN_PASSWORD_MAX = 1000

async function startSession(customerId: number): Promise<never> {
  const { token } = await createSession(customerId)
  const cookieStore = await cookies()
  cookieStore.set(CUSTOMER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
  redirect('/account')
}

export async function signupAction(formData: FormData): Promise<void> {
  const fields: Record<string, string> = {}
  for (const [key, value] of formData) if (typeof value === 'string') fields[key] = value
  const result = await registerCustomer(fields, addressKey(await headers()))
  if ('error' in result) {
    // A filled honeypot is a script: send it on its way without saying why.
    redirect(result.error === 'bot' ? '/login' : `/register?error=${result.error}`)
  }
  await startSession(result.id)
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    redirect('/login?error=missing_fields')
  }

  if (email.length > EMAIL_MAX || password.length > LOGIN_PASSWORD_MAX) {
    redirect('/login?error=invalid_credentials')
  }

  const id = await authenticate(email, password, addressKey(await headers()))
  if (id === null) {
    redirect('/login?error=invalid_credentials')
  }

  await startSession(id)
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value
  if (token) await endSession(token)
  cookieStore.delete(CUSTOMER_COOKIE_NAME)
  redirect('/login')
}
