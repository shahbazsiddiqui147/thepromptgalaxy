'use client'

export type UploadedMedia = {
  id: number
  alt: string
  filename: string | null
  url: string | null
  thumb: string | null
}

function cardFromDoc(doc: {
  id: number
  alt?: string | null
  filename?: string | null
  url?: string | null
  sizes?: { thumbnail?: { url?: string | null } | null } | null
}): UploadedMedia {
  return {
    id: doc.id,
    alt: doc.alt || '',
    filename: doc.filename ?? null,
    url: doc.url ?? null,
    thumb: doc.sizes?.thumbnail?.url || doc.url || null,
  }
}

/**
 * Creates a media document through Payload’s REST API, so sharp makes the WebP
 * sizes and the storage plugin puts every file in the media bucket.
 */
export async function uploadMediaFile(file: File, alt: string): Promise<UploadedMedia> {
  if (!file.type.startsWith('image/')) throw new Error('Only images can be uploaded.')
  const fallbackAlt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
  const formData = new FormData()
  formData.append('_payload', JSON.stringify({ alt: alt.trim() || fallbackAlt }))
  formData.append('file', file)

  const response = await fetch('/api/media', { method: 'POST', credentials: 'include', body: formData })
  const body = (await response.json().catch(() => null)) as { doc?: Parameters<typeof cardFromDoc>[0]; errors?: { message?: string }[] } | null
  if (!response.ok || !body?.doc) {
    throw new Error(body?.errors?.[0]?.message || `Upload failed (${response.status}).`)
  }
  return cardFromDoc(body.doc)
}
