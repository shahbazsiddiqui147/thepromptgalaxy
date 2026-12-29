'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { friendly } from '@/lib/admin/errors'
import { failed, optionalId, type FormState } from '@/lib/admin/http'
import * as inbox from '@/lib/admin/inbox'
import { requireAdmin } from '@/lib/admin/session'

const unchanged: FormState = { error: null, message: null }

/** Runs a change for a signed-in admin and refreshes the admin, counts in the menu included. */
async function change(work: (id: number) => Promise<unknown>, formData: FormData): Promise<string | null> {
  await requireAdmin()
  const id = optionalId(formData.get('id'))
  if (!id) return 'This record no longer exists.'
  try {
    await work(id)
  } catch (error) {
    return friendly(error)
  }
  revalidatePath('/admin', 'layout')
  return null
}

export async function setMessageStateAction(formData: FormData): Promise<void> {
  const state = inbox.MESSAGE_STATES.find((known) => known === formData.get('state'))
  if (state) await change((id) => inbox.setMessageState(id, state), formData)
}

export async function deleteMessageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const error = await change(inbox.deleteMessage, formData)
  return error ? failed(error) : unchanged
}

export async function approveSubmissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let promptId = 0
  const error = await change(async (id) => {
    promptId = await inbox.approveSubmission(id)
  }, formData)
  if (error) return failed(error)
  redirect(`/admin/prompts/${promptId}/?saved=1`)
}

export async function rejectSubmissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const error = await change(inbox.rejectSubmission, formData)
  return error ? failed(error) : unchanged
}

export async function deleteSubmissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const error = await change(inbox.deleteSubmission, formData)
  if (error) return failed(error)
  redirect('/admin/submissions/?deleted=1')
}
