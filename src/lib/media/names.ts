/** File names exactly as Payload made them, so uploads before and after the switch look alike. */
import sanitize from 'sanitize-filename'

const stem = (name: string) => name.substring(0, name.lastIndexOf('.')) || name

/** The stored name for an uploaded file, before any numbering: every upload is kept as WebP. */
export const storedName = (original: string) => `${sanitize(stem(original)) || 'upload'}.webp`

/** photo.webp -> photo-1.webp; photo-1.webp -> photo-2.webp. */
export function incrementName(name: string): string {
  const base = stem(name)
  const found = base.match(/(.*)-(\d+)$/)
  return `${found ? `${found[1]}-${Number(found[2]) + 1}` : `${base}-1`}.webp`
}

export const sizeName = (filename: string, width: number, height: number) => `${stem(filename)}-${width}x${height}.webp`
