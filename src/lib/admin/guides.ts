/** Saving, loading and listing guides and their authors for the admin. No Next imports. */
import { and, asc, count, desc, eq, inArray, ne } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { authors, guideBlocks, guideFaqs, guideRelated, guides, media, prompts } from '@/db/schema'
import { toCard, type MediaCard } from '@/lib/media/library'
import { freeSlug, slugify } from '@/lib/slug'
import { parseTable } from '@/lib/guideTable'
import { AdminError } from './errors'
import type { Intent, Status } from './prompts'
import { sanitizeRichText } from './sanitize'

export type Block =
  | { kind: 'text'; html: string }
  | { kind: 'image'; mediaId: number | null; media2Id: number | null; caption: string; caption2: string }
  | { kind: 'prompt'; promptId: number | null }
  | { kind: 'table'; text: string }

export type GuideInput = {
  title: string
  summary: string
  coverMediaId: number | null
  authorId: number | null
  /** YYYY-MM-DD, or null. */
  testedOn: string | null
  blocks: Block[]
  faqs: { question: string; answer: string }[]
  relatedIds: number[]
  seoTitle: string
  seoDescription: string
}

export const emptyGuide = (): GuideInput => ({
  title: '', summary: '', coverMediaId: null, authorId: null, testedOn: null, blocks: [], faqs: [], relatedIds: [], seoTitle: '', seoDescription: '',
})

// ---- reading the browser's form ------------------------------------------------

function idOf(value: unknown): number | null {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  return typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null
}
const raw = (value: unknown) => (typeof value === 'string' ? value : '')
const text = (value: unknown) => raw(value).trim()
const objects = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object') : []

function blockOf(row: Record<string, unknown>): Block[] {
  switch (row.kind) {
    case 'text':
      return [{ kind: 'text', html: raw(row.html) }]
    case 'image':
      return [{ kind: 'image', mediaId: idOf(row.mediaId), media2Id: idOf(row.media2Id), caption: text(row.caption), caption2: text(row.caption2) }]
    case 'prompt':
      return [{ kind: 'prompt', promptId: idOf(row.promptId) }]
    case 'table':
      return [{ kind: 'table', text: text(row.text) }]
    default:
      return []
  }
}

export function parseGuideInput(json: string): GuideInput | null {
  let data: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(json)
    if (!parsed || typeof parsed !== 'object') return null
    data = parsed as Record<string, unknown>
  } catch {
    return null
  }
  return {
    title: text(data.title),
    summary: text(data.summary),
    coverMediaId: idOf(data.coverMediaId),
    authorId: idOf(data.authorId),
    testedOn: text(data.testedOn) || null,
    blocks: objects(data.blocks).flatMap(blockOf),
    faqs: objects(data.faqs).map((row) => ({ question: text(row.question), answer: text(row.answer) })),
    relatedIds: (Array.isArray(data.relatedIds) ? data.relatedIds : []).flatMap((value) => idOf(value) ?? []),
    seoTitle: text(data.seoTitle),
    seoDescription: text(data.seoDescription),
  }
}

// ---- rules ---------------------------------------------------------------------

/** A block with nothing in it is dropped on save, not refused. */
const isEmpty = (block: Block) =>
  (block.kind === 'text' && !sanitizeRichText(block.html)) ||
  (block.kind === 'table' && !block.text) ||
  (block.kind === 'image' && !block.mediaId && !block.media2Id && !block.caption && !block.caption2) ||
  (block.kind === 'prompt' && !block.promptId)

const validDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)

function problem(input: GuideInput, live: boolean, unpublishing: boolean): string | null {
  if (!input.title) return 'Title is required.'
  if (input.testedOn && !validDay(input.testedOn)) return 'Enter the tested date as a real date, YYYY-MM-DD.'
  if (unpublishing || !live) return null
  if (!input.summary) return 'A summary is required before publishing.'
  if (!input.coverMediaId) return 'Choose a cover image before publishing.'
  if (!input.authorId) return 'Choose an author before publishing.'
  // Checked before empty blocks are dropped: a block added and left unfinished is a mistake to report.
  for (const block of input.blocks) {
    if (block.kind === 'image' && !block.mediaId) return 'Every image block needs a first image.'
    if (block.kind === 'prompt' && !block.promptId) return 'Every prompt block needs a prompt.'
    if (block.kind === 'table' && block.text && parseTable(block.text).length < 2) return 'A table needs a heading row and at least one more row.'
  }
  if (input.blocks.every(isEmpty)) return 'The body is empty.'
  if (input.faqs.some((faq) => Boolean(faq.question) !== Boolean(faq.answer))) return 'Each FAQ needs both a question and an answer.'
  return null
}

export async function saveGuide(id: number | null, input: GuideInput, intent: Intent, now = new Date()): Promise<{ id: number; slug: string; status: Status }> {
  const db = getDb()
  const [existing] = id ? await db.select().from(guides).where(eq(guides.id, id)) : []
  if (id && !existing) throw new AdminError('This guide no longer exists.')

  // As with prompts: saving a live guide changes the live page, so it stays published.
  const status: Status = intent === 'publish' || (intent === 'draft' && existing?.status === 'published') ? 'published' : 'draft'
  const wrong = problem(input, status === 'published', intent === 'unpublish')
  if (wrong) throw new AdminError(wrong)

  // Published once means the address is public: it never changes again.
  const slug =
    existing?.publishedAt && existing.slug
      ? existing.slug
      : await freeSlug(slugify(input.title) || 'guide', async (candidate) => {
          const same = eq(guides.slug, candidate)
          const [row] = await db.select({ id: guides.id }).from(guides).where(id ? and(same, ne(guides.id, id)) : same).limit(1)
          return Boolean(row)
        })

  const values = {
    title: input.title,
    slug,
    summary: input.summary || null,
    coverMediaId: input.coverMediaId,
    authorId: input.authorId,
    testedOn: input.testedOn,
    seoTitle: input.seoTitle.slice(0, 60) || null,
    seoDescription: input.seoDescription.slice(0, 160) || null,
    status,
    publishedAt: existing?.publishedAt ?? (status === 'published' ? now : null),
    updatedAt: now,
  }

  const saved = await db.transaction(async (tx) => {
    const guideId = existing
      ? (await tx.update(guides).set(values).where(eq(guides.id, existing.id)).returning({ id: guides.id }))[0].id
      : (await tx.insert(guides).values({ ...values, createdAt: now }).returning({ id: guides.id }))[0].id

    for (const table of [guideBlocks, guideFaqs, guideRelated]) await tx.delete(table).where(eq(table.guideId, guideId))

    const blocks = input.blocks.filter((block) => !isEmpty(block)).map((block, position) => ({
      guideId,
      position,
      kind: block.kind,
      body: block.kind === 'text' ? sanitizeRichText(block.html) : block.kind === 'table' ? block.text : null,
      mediaId: block.kind === 'image' ? block.mediaId : null,
      media2Id: block.kind === 'image' ? block.media2Id : null,
      caption: block.kind === 'image' ? block.caption || null : null,
      caption2: block.kind === 'image' ? block.caption2 || null : null,
      promptId: block.kind === 'prompt' ? block.promptId : null,
    }))
    const faqs = input.faqs.filter((faq) => faq.question && faq.answer).map((faq, position) => ({ ...faq, guideId, position }))
    const wanted = [...new Set(input.relatedIds)].filter((related) => related !== guideId)
    const known = wanted.length ? new Set((await tx.select({ id: guides.id }).from(guides).where(inArray(guides.id, wanted))).map((row) => row.id)) : new Set<number>()
    const related = wanted.filter((value) => known.has(value)).map((relatedGuideId, position) => ({ guideId, position, relatedGuideId }))

    if (blocks.length) await tx.insert(guideBlocks).values(blocks)
    if (faqs.length) await tx.insert(guideFaqs).values(faqs)
    if (related.length) await tx.insert(guideRelated).values(related)
    return guideId
  })
  return { id: saved, slug, status }
}

export async function deleteGuide(id: number): Promise<void> {
  await getDb().delete(guides).where(eq(guides.id, id))
}

// ---- loading -------------------------------------------------------------------

export type LoadedGuide = {
  id: number
  slug: string | null
  status: Status
  publishedAt: string | null
  input: GuideInput
  media: MediaCard[]
  prompts: { id: number; title: string; status: Status }[]
  related: { id: number; title: string; status: Status }[]
}

export async function loadGuide(id: number): Promise<LoadedGuide | null> {
  const db = getDb()
  const [row] = await db.select().from(guides).where(eq(guides.id, id))
  if (!row) return null
  const [blockRows, faqRows, relatedRows] = await Promise.all([
    db.select().from(guideBlocks).where(eq(guideBlocks.guideId, id)).orderBy(asc(guideBlocks.position)),
    db.select().from(guideFaqs).where(eq(guideFaqs.guideId, id)).orderBy(asc(guideFaqs.position)),
    db
      .select({ id: guides.id, title: guides.title, status: guides.status })
      .from(guideRelated)
      .innerJoin(guides, eq(guides.id, guideRelated.relatedGuideId))
      .where(eq(guideRelated.guideId, id))
      .orderBy(asc(guideRelated.position)),
  ])
  const mediaIds = [row.coverMediaId, ...blockRows.flatMap((block) => [block.mediaId, block.media2Id])].filter((value): value is number => value !== null)
  const promptIds = blockRows.flatMap((block) => (block.promptId === null ? [] : [block.promptId]))
  const [files, embedded] = await Promise.all([
    mediaIds.length ? db.select().from(media).where(inArray(media.id, mediaIds)) : [],
    promptIds.length ? db.select({ id: prompts.id, title: prompts.title, status: prompts.status }).from(prompts).where(inArray(prompts.id, promptIds)) : [],
  ])

  return {
    id,
    slug: row.slug,
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    media: files.map(toCard),
    prompts: embedded,
    related: relatedRows,
    input: {
      title: row.title,
      summary: row.summary ?? '',
      coverMediaId: row.coverMediaId,
      authorId: row.authorId,
      testedOn: row.testedOn,
      blocks: blockRows.map((block): Block => {
        if (block.kind === 'text') return { kind: 'text', html: block.body ?? '' }
        if (block.kind === 'table') return { kind: 'table', text: block.body ?? '' }
        if (block.kind === 'prompt') return { kind: 'prompt', promptId: block.promptId }
        return { kind: 'image', mediaId: block.mediaId, media2Id: block.media2Id, caption: block.caption ?? '', caption2: block.caption2 ?? '' }
      }),
      faqs: faqRows.map((faq) => ({ question: faq.question ?? '', answer: faq.answer ?? '' })),
      relatedIds: relatedRows.map((related) => related.id),
      seoTitle: row.seoTitle ?? '',
      seoDescription: row.seoDescription ?? '',
    },
  }
}

export type GuideListItem = { id: number; title: string; slug: string | null; status: Status; author: string | null; updatedAt: string }

export async function listGuides(): Promise<GuideListItem[]> {
  const rows = await getDb()
    .select({ guide: guides, author: authors.name })
    .from(guides)
    .leftJoin(authors, eq(authors.id, guides.authorId))
    .orderBy(desc(guides.updatedAt), desc(guides.id))
  return rows.map(({ guide, author }) => ({ id: guide.id, title: guide.title, slug: guide.slug, status: guide.status, author, updatedAt: guide.updatedAt.toISOString() }))
}

// ---- authors -------------------------------------------------------------------

export type AuthorInput = { name: string; bio: string; avatarMediaId: number | null }
export type AuthorListItem = AuthorInput & { id: number; slug: string; avatar: MediaCard | null; guideCount: number }

export async function listAuthors(): Promise<AuthorListItem[]> {
  const db = getDb()
  const [rows, counts] = await Promise.all([
    db.select({ author: authors, avatar: media }).from(authors).leftJoin(media, eq(media.id, authors.avatarMediaId)).orderBy(asc(authors.name)),
    db.select({ id: guides.authorId, total: count() }).from(guides).groupBy(guides.authorId),
  ])
  const byId = new Map(counts.map((row) => [row.id, row.total]))
  return rows.map(({ author, avatar }) => ({
    id: author.id,
    name: author.name,
    slug: author.slug,
    bio: author.bio ?? '',
    avatarMediaId: author.avatarMediaId,
    avatar: avatar ? toCard(avatar) : null,
    guideCount: byId.get(author.id) ?? 0,
  }))
}

export async function saveAuthor(id: number | null, input: AuthorInput): Promise<number> {
  const db = getDb()
  const name = input.name.trim()
  if (!name) throw new AdminError('Name is required.')
  const [existing] = id ? await db.select().from(authors).where(eq(authors.id, id)) : []
  if (id && !existing) throw new AdminError('This author no longer exists.')
  const [live] = existing
    ? await db.select({ id: guides.id }).from(guides).where(and(eq(guides.authorId, existing.id), eq(guides.status, 'published'))).limit(1)
    : []

  // A published page links to this address, so it stays.
  const slug =
    existing && live
      ? existing.slug
      : await freeSlug(slugify(name) || 'author', async (candidate) => {
          const same = eq(authors.slug, candidate)
          const [row] = await db.select({ id: authors.id }).from(authors).where(id ? and(same, ne(authors.id, id)) : same).limit(1)
          return Boolean(row)
        })

  const values = { name, slug, bio: input.bio.trim() || null, avatarMediaId: input.avatarMediaId, updatedAt: new Date() }
  if (existing) {
    await db.update(authors).set(values).where(eq(authors.id, existing.id))
    return existing.id
  }
  return (await db.insert(authors).values(values).returning({ id: authors.id }))[0].id
}

export async function deleteAuthor(id: number): Promise<void> {
  const db = getDb()
  const [{ total }] = await db.select({ total: count() }).from(guides).where(eq(guides.authorId, id))
  if (total > 0) throw new AdminError(`This author has ${total} guide${total === 1 ? '' : 's'}, so they can’t be deleted.`)
  await db.delete(authors).where(eq(authors.id, id))
}
