/** Database rows to the records in ./types. Pure functions. */
import type { categories, contentTypes, media, styles, tools } from '@/db/schema'
import { mediaUrl } from '@/lib/storage'
import type { CategoryRecord, ContentTypeRecord, ImageVariant, MediaRecord, StyleRecord, ToolRecord } from './types'

function variant(filename: string | null, width: number | null, height: number | null): ImageVariant | null {
  return filename ? { url: mediaUrl(filename), width, height } : null
}

export function toMedia(row: typeof media.$inferSelect | null): MediaRecord | null {
  if (!row) return null
  return {
    id: row.id,
    filename: row.filename,
    alt: row.alt,
    url: mediaUrl(row.filename),
    width: row.width,
    height: row.height,
    thumbnail: variant(row.thumbFilename, row.thumbWidth, row.thumbHeight),
    card: variant(row.cardFilename, row.cardWidth, row.cardHeight),
  }
}

export function toCategory(row: typeof categories.$inferSelect): CategoryRecord {
  const { id, name, slug, description, colorHex, sortOrder } = row
  return { id, name, slug, description, colorHex, sortOrder, updatedAt: row.updatedAt.toISOString() }
}

export function toStyle(row: typeof styles.$inferSelect): StyleRecord {
  const { id, name, slug, colorHex, sortOrder } = row
  return { id, name, slug, colorHex, sortOrder, updatedAt: row.updatedAt.toISOString() }
}

export function toTool(row: typeof tools.$inferSelect): ToolRecord {
  const { id, name, slug, vendor, sortOrder, supportsReferenceImage, active } = row
  return { id, name, slug, vendor, sortOrder, supportsReferenceImage, active, updatedAt: row.updatedAt.toISOString() }
}

export function toContentType(row: typeof contentTypes.$inferSelect): ContentTypeRecord {
  // This field order is what /api/v1/meta sends, and so what its ETag is made from.
  const { id, slug, name, usesSteps } = row
  return { id, slug, name, usesSteps }
}
