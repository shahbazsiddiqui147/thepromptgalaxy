'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { friendly } from '@/lib/admin/errors'
import { failed, optionalId, textValue, type FormState } from '@/lib/admin/http'
import { deletePrompt, listPrompts, parsePromptInput, savePrompt, type Intent, type Status } from '@/lib/admin/prompts'
import { requireAdmin } from '@/lib/admin/session'

export type SavePromptState = { error: string | null; message: string | null; slug: string | null; status: Status | null }

const MESSAGES: Record<Intent, string> = { draft: 'Saved.', publish: 'Published.', unpublish: 'Unpublished. It is now a draft.' }

export async function savePromptAction(previous: SavePromptState, formData: FormData): Promise<SavePromptState> {
  await requireAdmin()
  const wanted = formData.get('intent')
  const intent: Intent = wanted === 'publish' || wanted === 'unpublish' ? wanted : 'draft'
  const id = optionalId(formData.get('id'))
  const input = parsePromptInput(textValue(formData, 'payload'))
  // A failed save keeps showing the status and address the prompt really has.
  const failure = (error: string): SavePromptState => ({ ...previous, message: null, error })
  if (!input) return failure('The form could not be read. Try again.')

  let saved
  try {
    saved = await savePrompt(id, input, intent)
  } catch (error) {
    return failure(friendly(error))
  }
  revalidatePath('/', 'layout')
  if (!id) redirect(`/admin/prompts/${saved.id}/?saved=1`)
  return { error: null, message: MESSAGES[intent], slug: saved.slug, status: saved.status }
}

export async function deletePromptAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const id = optionalId(formData.get('id'))
  if (!id) return failed('Missing prompt.')
  try {
    await deletePrompt(id)
  } catch (error) {
    return failed(friendly(error))
  }
  revalidatePath('/', 'layout')
  redirect('/admin/prompts/?deleted=1')
}

export async function searchPrompts(query: string): Promise<{ id: number; title: string; status: string }[]> {
  await requireAdmin()
  const { docs } = await listPrompts({ q: query, limit: 12 })
  return docs.map(({ id, title, status }) => ({ id, title, status }))
}
