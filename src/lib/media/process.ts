/**
 * The same processing Payload applied (src/collections/Media.ts): WebP at quality
 * 80, the original at most 2000px wide, copies 400px and 800px wide, metadata
 * stripped, rotation taken from EXIF, nothing enlarged.
 */
import sharp, { type ResizeOptions } from 'sharp'
import { AdminError } from '@/lib/admin/errors'

const WEBP = { quality: 80, effort: 6 } as const
// sharp's names for what it read. AVIF reports as heif. SVG is left out on purpose: it can carry scripts.
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif'])
const ANIMATABLE = new Set(['gif', 'webp', 'heif'])

export type Rendition = { data: Buffer; width: number; height: number; filesize: number }
export type Processed = { original: Rendition; thumbnail: Rendition; card: Rendition }

export async function processImage(input: Buffer): Promise<Processed> {
  const meta = await sharp(input).metadata().catch(() => null)
  if (!meta?.format || !ACCEPTED.has(meta.format)) {
    throw new AdminError('That file is not an image this site accepts. Use JPG, PNG, WebP, GIF, TIFF or AVIF.')
  }
  const animated = ANIMATABLE.has(meta.format)
  const { pages } = await sharp(input, { animated }).metadata()

  const render = async (resize: ResizeOptions): Promise<Rendition> => {
    const { data, info } = await sharp(input, { animated }).rotate().resize(resize).toFormat('webp', WEBP).toBuffer({ resolveWithObject: true })
    // An animation's frames are stacked, so its height is that of one frame.
    return { data, width: info.width, height: pages ? info.height / pages : info.height, filesize: data.length }
  }

  return {
    original: await render({ width: 2000, fit: 'inside', withoutEnlargement: true }),
    thumbnail: await render({ width: 400, withoutEnlargement: true }),
    card: await render({ width: 800, withoutEnlargement: true }),
  }
}
