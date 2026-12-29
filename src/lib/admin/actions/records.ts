'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { friendly } from '@/lib/admin/errors'
import { checked, done, failed, numberValue, optionalId, stringList, textValue, type FormState } from '@/lib/admin/http'
import { requireAdmin } from '@/lib/admin/session'
import { saveAdSettings, saveSiteSettings } from '@/lib/admin/settings'
import * as taxonomy from '@/lib/admin/taxonomy'
import { deleteMedia, listMedia, updateAlt } from '@/lib/media/library'

/** Runs a change for a signed-in admin, refreshes the public site, and turns a failure into a message. */
async function change(work: () => Promise<unknown>): Promise<string | null> {
  await requireAdmin()
  try {
    await work()
  } catch (error) {
    return friendly(error)
  }
  revalidatePath('/', 'layout')
  return null
}

export async function browseMedia(query: string, page = 1) {
  await requireAdmin()
  return listMedia({ q: query, page })
}

export async function updateMediaAlt(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = optionalId(formData.get('id'))
  const error = await change(() => updateAlt(id!, textValue(formData, 'alt')))
  return error ? failed(error) : done('Alt text saved.')
}

export async function removeMedia(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = optionalId(formData.get('id'))
  const error = await change(() => deleteMedia(id!))
  if (error) return failed(error)
  redirect('/admin/media/?deleted=1')
}

export async function saveSiteSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const error = await change(() => saveSiteSettings({ logoMediaId: optionalId(formData.get('logo')), faviconMediaId: optionalId(formData.get('favicon')) }))
  if (error) return failed(error)
  redirect('/admin/site-settings/?saved=1')
}

export async function saveAdSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const error = await change(() =>
    saveAdSettings({
      enabled: checked(formData, 'enabled'),
      leaderboardCode: textValue(formData, 'leaderboardCode'),
      inContentCode: textValue(formData, 'inContentCode'),
      sidebarCode: textValue(formData, 'sidebarCode'),
    }),
  )
  if (error) return failed(error)
  redirect('/admin/ad-settings/?saved=1')
}

export async function saveTaxonomy(_prev: FormState, formData: FormData): Promise<FormState> {
  const kind = formData.get('kind')
  if (!taxonomy.isKind(kind)) return failed('Unknown list.')
  let id = optionalId(formData.get('id'))
  const error = await change(async () => {
    id = await taxonomy.save(kind, id, {
      name: textValue(formData, 'name'),
      sortOrder: numberValue(formData, 'sortOrder'),
      description: textValue(formData, 'description'),
      colorHex: textValue(formData, 'colorHex'),
      iconMediaId: optionalId(formData.get('icon')),
      helps: stringList(formData, 'helps'),
      hurts: stringList(formData, 'hurts'),
      vendor: textValue(formData, 'vendor'),
      supportsReferenceImage: checked(formData, 'supportsReferenceImage'),
      supportsChains: checked(formData, 'supportsChains'),
      active: checked(formData, 'active'),
      usesSteps: checked(formData, 'usesSteps'),
    })
  })
  if (error) return failed(error)
  redirect(`/admin/${kind}/${id}/?saved=1`)
}

export async function deleteTaxonomy(_prev: FormState, formData: FormData): Promise<FormState> {
  const kind = formData.get('kind')
  const id = optionalId(formData.get('id'))
  if (!taxonomy.isKind(kind) || !id) return failed('Unknown list.')
  const error = await change(() => taxonomy.remove(kind, id))
  if (error) return failed(error)
  redirect(`/admin/${kind}/?deleted=1`)
}
