/** The media library: upload, search, alt text, delete. */
import { count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { authors, categories, guideBlocks, guides, media, prompts, promptExamples, promptSteps, siteSettings } from '@/db/schema'
import { AdminError } from '@/lib/admin/errors'
import { mediaUrl } from '@/lib/storage'
import { containsWords } from '@/lib/queries'
import { incrementName, sizeName, storedName } from './names'
import { processImage } from './process'
import { mediaStore, NameTaken } from './store'

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
export const PAGE_SIZE = 24

export type MediaRow = typeof media.$inferSelect

export type MediaCard = {
  id: number
  alt: string
  filename: string
  url: string
  thumb: string
  filesize: number | null
  width: number | null
  height: number | null
  createdAt: string
}

export function toCard(row: MediaRow): MediaCard {
  const { id, alt, filename, filesize, width, height } = row
  return {
    id, alt, filename, filesize, width, height,
    url: mediaUrl(filename),
    thumb: mediaUrl(row.thumbFilename ?? filename),
    createdAt: row.createdAt.toISOString(),
  }
}

/** True when a row already uses any of these names. */
async function recorded(names: string[]): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: media.id })
    .from(media)
    .where(or(inArray(media.filename, names), inArray(media.thumbFilename, names), inArray(media.cardFilename, names)))
    .limit(1)
  return Boolean(row)
}

export async function uploadImage(input: Buffer, originalName: string, alt: string): Promise<MediaRow> {
  if (input.length > MAX_UPLOAD_BYTES) throw new AdminError('Images can be at most 20 MB.')
  const { original, thumbnail, card } = await processImage(input)
  const store = mediaStore()

  let filename = storedName(originalName)
  for (let attempt = 0; attempt < 100; attempt++, filename = incrementName(filename)) {
    const thumbFilename = sizeName(filename, thumbnail.width, thumbnail.height)
    const cardFilename = sizeName(filename, card.width, card.height)
    // A small image gives both copies the same name; it is written once.
    const files = new Map([[filename, original.data], [thumbFilename, thumbnail.data], [cardFilename, card.data]])
    if (await recorded([...files.keys()])) continue
    if ((await Promise.all([...files.keys()].map((name) => store.has(name)))).some(Boolean)) continue

    const written: string[] = []
    try {
      for (const [name, data] of files) {
        await store.put(name, data)
        written.push(name)
      }
      const [row] = await getDb()
        .insert(media)
        .values({
          filename,
          alt: alt.trim() || originalName,
          mimeType: 'image/webp',
          filesize: original.filesize, width: original.width, height: original.height,
          thumbFilename, thumbFilesize: thumbnail.filesize, thumbWidth: thumbnail.width, thumbHeight: thumbnail.height,
          cardFilename, cardFilesize: card.filesize, cardWidth: card.width, cardHeight: card.height,
        })
        .returning()
      return row
    } catch (error) {
      await Promise.all(written.map((name) => store.remove(name).catch(() => {})))
      // Someone else took the name in the meantime: try the next one.
      if (!(error instanceof NameTaken)) throw error
    }
  }
  throw new AdminError('Could not find a free file name. Rename the file and try again.')
}

export async function listMedia({ q = '', page = 1 }: { q?: string; page?: number } = {}) {
  const db = getDb()
  const term = q.trim()
  const where = term ? or(containsWords(media.alt, term), ilike(media.filename, `%${term.replace(/[\\%_]/g, '\\$&')}%`)) : undefined
  const [{ total }] = await db.select({ total: count() }).from(media).where(where)
  const rows = await db.select().from(media).where(where).orderBy(desc(media.createdAt), desc(media.id)).limit(PAGE_SIZE).offset((Math.max(1, page) - 1) * PAGE_SIZE)
  return { docs: rows.map(toCard), totalDocs: total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)), page: Math.max(1, page) }
}

export async function updateAlt(id: number, alt: string): Promise<void> {
  if (!alt.trim()) throw new AdminError('Alt text is required.')
  await getDb().update(media).set({ alt: alt.trim(), updatedAt: new Date() }).where(eq(media.id, id))
}

/** Where an image is shown, in words for the admin. */
async function usage(id: number): Promise<string[]> {
  const db = getDb()
  const titled = { title: prompts.title }
  const [direct, stepUse, exampleUse, iconUse, [settings], coverUse, blockUse, avatarUse] = await Promise.all([
    db.select(titled).from(prompts).where(or(eq(prompts.coverMediaId, id), eq(prompts.referenceMediaId, id))),
    db.select(titled).from(promptSteps).innerJoin(prompts, eq(prompts.id, promptSteps.promptId)).where(eq(promptSteps.exampleMediaId, id)),
    db.select(titled).from(promptExamples).innerJoin(prompts, eq(prompts.id, promptExamples.promptId)).where(eq(promptExamples.mediaId, id)),
    db.select({ name: categories.name }).from(categories).where(eq(categories.iconMediaId, id)),
    db.select().from(siteSettings),
    db.select({ title: guides.title }).from(guides).where(eq(guides.coverMediaId, id)),
    db.select({ title: guides.title }).from(guideBlocks).innerJoin(guides, eq(guides.id, guideBlocks.guideId)).where(or(eq(guideBlocks.mediaId, id), eq(guideBlocks.media2Id, id))),
    db.select({ name: authors.name }).from(authors).where(eq(authors.avatarMediaId, id)),
  ])
  const places = [...new Set([...direct, ...stepUse, ...exampleUse].map((row) => `the prompt “${row.title}”`))]
  places.push(...iconUse.map((row) => `the subject “${row.name}”`))
  places.push(...new Set([...coverUse, ...blockUse].map((row) => `the guide “${row.title}”`)))
  places.push(...avatarUse.map((row) => `the author “${row.name}”`))
  if (settings && (settings.logoMediaId === id || settings.faviconMediaId === id)) places.push('site settings')
  return places
}

export async function deleteMedia(id: number): Promise<void> {
  const db = getDb()
  const [row] = await db.select().from(media).where(eq(media.id, id))
  if (!row) return
  const places = await usage(id)
  if (places.length > 0) {
    const shown = places.slice(0, 5).join(', ')
    throw new AdminError(`This image is used by ${shown}${places.length > 5 ? ` and ${places.length - 5} more` : ''}. Remove it there first.`)
  }
  // The row first: if the database refuses, the files must still be there.
  await db.delete(media).where(eq(media.id, id))
  const store = mediaStore()
  for (const name of new Set([row.filename, row.thumbFilename, row.cardFilename])) {
    if (name && !(await recorded([name]))) await store.remove(name).catch((error) => console.error('could not remove', name, error))
  }
}
