'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { authenticate, createCustomer, createSession, endSession, SESSION_SECONDS } from '@/lib/accounts'
import { addressKey } from '@/lib/auth/address'
import { CUSTOMER_COOKIE_NAME } from '@/lib/customerAuth'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  const name = String(formData.get('name') ?? '').trim()
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  if (!name || !email || !password) {
    redirect('/register?error=missing_fields')
  }
  if (!EMAIL_RE.test(email)) {
    redirect('/register?error=invalid_email')
  }
  if (password.length < 8) {
    redirect('/register?error=weak_password')
  }

  const id = await createCustomer(name, email, password)
  if (id === null) {
    redirect('/register?error=email_taken')
  }

  await startSession(id)
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    redirect('/login?error=missing_fields')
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
