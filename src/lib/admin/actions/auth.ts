'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { signIn } from '@/lib/admin/auth'
import { friendly } from '@/lib/admin/errors'
import { done, failed, safeNextPath, type FormState } from '@/lib/admin/http'
import { changePassword } from '@/lib/admin/people'
import { endSession, requireAdmin, sessionToken, startSession } from '@/lib/admin/session'
import { addressKey } from '@/lib/auth/address'

function loginError(code: string, next: string): never {
  const search = new URLSearchParams({ error: code })
  if (next !== '/admin/') search.set('next', next)
  redirect(`/admin/login/?${search.toString()}`)
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '')
  const password = String(formData.get('password') ?? '')
  const next = safeNextPath(formData.get('next'))
  if (!email.trim() || !password) loginError('missing', next)

  const id = await signIn(email, password, addressKey(await headers()))
  if (!id) loginError('invalid', next)
  await startSession(id)
  redirect(next)
}

export async function logoutAction(): Promise<void> {
  await endSession()
  redirect('/admin/login/')
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireAdmin()
  const next = String(formData.get('next') ?? '')
  if (next !== String(formData.get('again') ?? '')) return failed('The two new passwords differ.')
  try {
    await changePassword(user.id, String(formData.get('current') ?? ''), next, (await sessionToken())!)
  } catch (error) {
    return failed(friendly(error))
  }
  return done('Password changed. You are signed out everywhere else.')
}
