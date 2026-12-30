/**
 * Reading guides and authors for the public pages. Everything here except findGuideForPreview
 * filters on status, so a draft cannot reach the site.
 */
import { cache } from 'react'
import { and, asc, desc, eq, exists, inArray, type SQL } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { authors, guideBlocks, guideFaqs, guideRelated, guides, media, prompts } from '@/db/schema'
import { findPublished } from './content/prompts'
import { toMedia } from './content/records'
import type { MediaRecord, PromptRecord } from './content/types'
import { parseTable } from './guideTable'
import type { IndexedGuide } from './siteIndex'

export type GuideCard = {
  id: number
  slug: string
  title: string
  summary: string
  cover: MediaRecord | null
  publishedAt: string | null
  updatedAt: string
}

export type Author = { id: number; name: string; slug: string; bio: string; avatar: MediaRecord | null; updatedAt: string }

export type GuideBlock =
  | { kind: 'text'; html: string }
  | { kind: 'image'; images: { media: MediaRecord; caption: string }[] }
  | { kind: 'prompt'; prompt: PromptRecord }
  | { kind: 'table'; rows: string[][] }

export type Guide = GuideCard & {
  author: Author | null
  testedOn: string | null
  seoTitle: string | null
  seoDescription: string | null
  blocks: GuideBlock[]
  faqs: { question: string; answer: string }[]
  related: GuideCard[]
}

const published = eq(guides.status, 'published')

/** The code can be live before the migration has made these tables; until then there are no guides. */
async function unlessMissing<T>(none: T, read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') return none
    throw error
  }
}

async function cards(where: SQL | undefined, limit = 100): Promise<GuideCard[]> {
  const rows = await getDb()
    .select({ guide: guides, cover: media })
    .from(guides)
    .leftJoin(media, eq(media.id, guides.coverMediaId))
    .where(where)
    .orderBy(desc(guides.publishedAt), desc(guides.id))
    .limit(limit)
  return rows.map(({ guide, cover }) => ({
    id: guide.id,
    slug: guide.slug ?? '',
    title: guide.title,
    summary: guide.summary ?? '',
    cover: toMedia(cover),
    publishedAt: guide.publishedAt?.toISOString() ?? null,
    updatedAt: guide.updatedAt.toISOString(),
  }))
}

export const listPublishedGuides = cache(() => unlessMissing([], () => cards(published)))

export const hasPublishedGuides = cache(() =>
  unlessMissing(false, async () => (await getDb().select({ id: guides.id }).from(guides).where(published).limit(1)).length > 0),
)

async function authorWhere(where: SQL): Promise<Author | null> {
  const [row] = await getDb().select({ author: authors, avatar: media }).from(authors).leftJoin(media, eq(media.id, authors.avatarMediaId)).where(where).limit(1)
  if (!row) return null
  const { id, name, slug, bio, updatedAt } = row.author
  return { id, name, slug, bio: bio ?? '', avatar: toMedia(row.avatar), updatedAt: updatedAt.toISOString() }
}

async function load(row: typeof guides.$inferSelect): Promise<Guide> {
  const db = getDb()
  const [[card], author, blockRows, faqRows, relatedRows] = await Promise.all([
    cards(eq(guides.id, row.id), 1),
    row.authorId === null ? null : authorWhere(eq(authors.id, row.authorId)),
    db.select().from(guideBlocks).where(eq(guideBlocks.guideId, row.id)).orderBy(asc(guideBlocks.position)),
    db.select().from(guideFaqs).where(eq(guideFaqs.guideId, row.id)).orderBy(asc(guideFaqs.position)),
    db.select({ id: guideRelated.relatedGuideId }).from(guideRelated).where(eq(guideRelated.guideId, row.id)).orderBy(asc(guideRelated.position)),
  ])
  const mediaIds = blockRows.flatMap((block) => [block.mediaId, block.media2Id]).filter((value): value is number => value !== null)
  const promptIds = blockRows.flatMap((block) => (block.promptId === null ? [] : [block.promptId]))
  const relatedIds = relatedRows.map((item) => item.id)
  const [files, embedded, related] = await Promise.all([
    mediaIds.length ? db.select().from(media).where(inArray(media.id, mediaIds)) : [],
    promptIds.length ? findPublished({ where: inArray(prompts.id, promptIds), limit: promptIds.length }) : [],
    relatedIds.length ? cards(and(published, inArray(guides.id, relatedIds))) : [],
  ])
  const fileById = new Map(files.map((file) => [file.id, toMedia(file)!]))
  const promptById = new Map(embedded.map((prompt) => [prompt.id, prompt]))

  const blocks = blockRows.flatMap((block): GuideBlock[] => {
    if (block.kind === 'text') return [{ kind: 'text', html: block.body ?? '' }]
    if (block.kind === 'table') return [{ kind: 'table', rows: parseTable(block.body ?? '') }]
    if (block.kind === 'prompt') {
      const prompt = block.promptId === null ? undefined : promptById.get(block.promptId)
      return prompt ? [{ kind: 'prompt', prompt }] : []
    }
    const images = [
      { file: block.mediaId === null ? undefined : fileById.get(block.mediaId), caption: block.caption },
      { file: block.media2Id === null ? undefined : fileById.get(block.media2Id), caption: block.caption2 },
    ].flatMap(({ file, caption }) => (file ? [{ media: file, caption: caption ?? '' }] : []))
    return images.length ? [{ kind: 'image', images }] : []
  })

  return {
    ...card,
    author,
    testedOn: row.testedOn,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    blocks,
    faqs: faqRows.map((faq) => ({ question: faq.question ?? '', answer: faq.answer ?? '' })),
    related: relatedIds.flatMap((id) => related.find((guide) => guide.id === id) ?? []),
  }
}

export const getGuideBySlug = cache((slug: string) =>
  unlessMissing<Guide | null>(null, async () => {
    const [row] = await getDb().select().from(guides).where(and(published, eq(guides.slug, slug))).limit(1)
    return row ? load(row) : null
  }),
)

/** Draft or published, for the admin's preview only. Never use this on a public page. */
export async function findGuideForPreview(id: number): Promise<Guide | null> {
  const [row] = await getDb().select().from(guides).where(eq(guides.id, id)).limit(1)
  return row ? load(row) : null
}

/** A condition on guides that embed a published prompt matching `filter`. */
function showsPrompt(filter: SQL | undefined): SQL {
  const embedded = getDb()
    .select({ id: guideBlocks.guideId })
    .from(guideBlocks)
    .innerJoin(prompts, eq(prompts.id, guideBlocks.promptId))
    .where(and(eq(guideBlocks.guideId, guides.id), eq(prompts.status, 'published'), filter))
  return exists(embedded)
}

/** Published guides that show a prompt in this category and style; either may be left out. */
export function guidesShowing({ categoryId, styleId }: { categoryId?: number; styleId?: number }, limit = 3): Promise<GuideCard[]> {
  const filter = and(categoryId ? eq(prompts.categoryId, categoryId) : undefined, styleId ? eq(prompts.styleId, styleId) : undefined)
  return unlessMissing([], () => cards(and(published, showsPrompt(filter)), limit))
}

/** For a prompt page: guides that show this prompt, then guides that show others of its style. */
export async function guidesForPrompt(promptId: number, styleId: number, limit = 3): Promise<GuideCard[]> {
  const [own, sameStyle] = await Promise.all([
    unlessMissing([], () => cards(and(published, showsPrompt(eq(prompts.id, promptId))), limit)),
    guidesShowing({ styleId }, limit),
  ])
  return [...own, ...sameStyle.filter((guide) => !own.some((item) => item.id === guide.id))].slice(0, limit)
}

/** An author and their published guides. */
export const getAuthorBySlug = cache((slug: string) =>
  unlessMissing<(Author & { guides: GuideCard[] }) | null>(null, async () => {
    const author = await authorWhere(eq(authors.slug, slug))
    return author ? { ...author, guides: await cards(and(published, eq(guides.authorId, author.id))) } : null
  }),
)

/** What the sitemap and llms.txt list: published guides, newest first. */
export function getGuideIndex(): Promise<IndexedGuide[]> {
  return unlessMissing([], async () => {
    const rows = await getDb()
      .select({ guide: guides, authorSlug: authors.slug })
      .from(guides)
      .innerJoin(authors, eq(authors.id, guides.authorId))
      .where(published)
      .orderBy(desc(guides.publishedAt), desc(guides.id))
    return rows.map(({ guide, authorSlug }) => ({ title: guide.title, slug: guide.slug ?? '', summary: guide.summary ?? '', updatedAt: guide.updatedAt.toISOString(), authorSlug }))
  })
}
