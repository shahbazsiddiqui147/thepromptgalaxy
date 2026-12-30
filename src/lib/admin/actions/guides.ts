'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { friendly } from '@/lib/admin/errors'
import { deleteAuthor, deleteGuide, parseGuideInput, saveAuthor, saveGuide } from '@/lib/admin/guides'
import { done, failed, optionalId, textValue, type FormState } from '@/lib/admin/http'
import type { Intent, Status } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'

export type SaveGuideState = { error: string | null; message: string | null; slug: string | null; status: Status | null }

const MESSAGES: Record<Intent, string> = { draft: 'Saved.', publish: 'Published.', unpublish: 'Unpublished. It is now a draft.' }

export async function saveGuideAction(previous: SaveGuideState, formData: FormData): Promise<SaveGuideState> {
  await requireAdmin()
  const wanted = formData.get('intent')
  const intent: Intent = wanted === 'publish' || wanted === 'unpublish' ? wanted : 'draft'
  const id = optionalId(formData.get('id'))
  const input = parseGuideInput(textValue(formData, 'payload'))
  // A failed save keeps showing the status and address the guide really has.
  const failure = (error: string): SaveGuideState => ({ ...previous, message: null, error })
  if (!input) return failure('The form could not be read. Try again.')

  let saved
  try {
    saved = await saveGuide(id, input, intent)
  } catch (error) {
    return failure(friendly(error))
  }
  revalidatePath('/', 'layout')
  if (!id) redirect(`/admin/guides/${saved.id}/?saved=1`)
  return { error: null, message: MESSAGES[intent], slug: saved.slug, status: saved.status }
}

export async function deleteGuideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const id = optionalId(formData.get('id'))
  if (!id) return failed('Missing guide.')
  try {
    await deleteGuide(id)
  } catch (error) {
    return failed(friendly(error))
  }
  revalidatePath('/', 'layout')
  redirect('/admin/guides/?deleted=1')
}

export async function saveAuthorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const id = optionalId(formData.get('id'))
  try {
    await saveAuthor(id, {
      name: textValue(formData, 'name'),
      bio: textValue(formData, 'bio'),
      avatarMediaId: optionalId(formData.get('avatarMediaId')),
    })
  } catch (error) {
    return failed(friendly(error))
  }
  revalidatePath('/', 'layout')
  return done(id ? 'Saved.' : 'Author added.')
}

export async function deleteAuthorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const id = optionalId(formData.get('id'))
  if (!id) return failed('Missing author.')
  try {
    await deleteAuthor(id)
  } catch (error) {
    return failed(friendly(error))
  }
  revalidatePath('/', 'layout')
  redirect('/admin/authors/?deleted=1')
}
