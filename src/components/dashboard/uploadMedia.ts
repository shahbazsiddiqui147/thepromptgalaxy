'use client'

import type { MediaCard } from '@/lib/media/library'

export type UploadedMedia = Pick<MediaCard, 'id' | 'alt' | 'filename' | 'url' | 'thumb'>

/** Sends one image to the admin's upload route, which makes the WebP sizes and stores them. */
export async function uploadMediaFile(file: File, alt: string): Promise<UploadedMedia> {
  if (!file.type.startsWith('image/')) throw new Error('Only images can be uploaded.')
  const form = new FormData()
  form.append('alt', alt)
  form.append('file', file)

  const response = await fetch('/admin/api/upload/', { method: 'POST', body: form })
  const body = (await response.json().catch(() => null)) as { doc?: MediaCard; error?: string } | null
  if (!response.ok || !body?.doc) throw new Error(body?.error || `Upload failed (${response.status}).`)
  return body.doc
}
