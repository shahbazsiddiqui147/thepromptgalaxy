/** The admin's cookie. Never import this from the public site's layout: it must stay static. */
import 'server-only'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createAdminSession, endAdminSession, MAX_SECONDS, userForToken, type AdminUser } from './auth'
import { openToken, sealToken, sessionSecret } from './cookie'

const secure = process.env.NODE_ENV === 'production'
// The __Host- prefix makes browsers insist on HTTPS, no Domain and Path=/.
const COOKIE = secure ? '__Host-tpg_admin' : 'tpg_admin'
const OPTIONS = { httpOnly: true, secure, sameSite: 'lax', path: '/' } as const

export async function sessionToken(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value
  return value ? openToken(value, sessionSecret()) : null
}

export async function getAdmin(): Promise<AdminUser | null> {
  const token = await sessionToken()
  return token ? userForToken(token) : null
}

export async function requireAdmin(): Promise<AdminUser> {
  return (await getAdmin()) ?? redirect('/admin/login/')
}

export async function startSession(userId: number): Promise<void> {
  const value = sealToken(await createAdminSession(userId), sessionSecret())
  // The database ends the session after two idle hours; the cookie only needs to outlast that.
  ;(await cookies()).set(COOKIE, value, { ...OPTIONS, maxAge: MAX_SECONDS })
}

export async function endSession(): Promise<void> {
  const token = await sessionToken()
  if (token) await endAdminSession(token)
  ;(await cookies()).set(COOKIE, '', { ...OPTIONS, maxAge: 0 })
}
