'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { friendly } from '@/lib/admin/errors'
import { failed, optionalId, textValue, type FormState } from '@/lib/admin/http'
import { deleteUser, saveUser } from '@/lib/admin/people'
import { requireAdmin } from '@/lib/admin/session'

export async function saveUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin()
  let id = optionalId(formData.get('id'))
  try {
    id = await saveUser(id, { email: textValue(formData, 'email'), name: textValue(formData, 'name'), password: String(formData.get('password') ?? '') }, me.id)
  } catch (error) {
    return failed(friendly(error))
  }
  // Needed even though no public page changes: without it Next 16 can leave a redirect
  // from a server action hanging on "Saving…" after the change has been made.
  revalidatePath('/admin', 'layout')
  redirect(`/admin/users/${id}/?saved=1`)
}

export async function deleteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin()
  const id = optionalId(formData.get('id'))
  if (!id) return failed('Missing user.')
  try {
    await deleteUser(id, me.id)
  } catch (error) {
    return failed(friendly(error))
  }
  revalidatePath('/admin', 'layout')
  redirect('/admin/users/?deleted=1')
}
