/** Saving, loading and listing prompts for the admin. No Next imports. */
import { and, asc, count, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm'
import { getDb } from '@/db/client'
import {
  categories, contentTypes, guideBlocks, guides, media, promptExamples, promptFaqs, promptRelated, prompts, promptSteps, promptTools, styles,
} from '@/db/schema'
import { toCard, type MediaCard } from '@/lib/media/library'
import { containsWords } from '@/lib/queries'
import { freeSlug, slugify } from '@/lib/slug'
import { AdminError } from './errors'
import { sanitizeRichText } from './sanitize'

export type Intent = 'draft' | 'publish' | 'unpublish'
export type Status = 'draft' | 'published'
export type Rating = 'general' | 'teen' | 'mature'

export type PromptInput = {
  title: string
  blurb: string
  categoryId: number | null
  styleId: number | null
  contentTypeId: number | null
  contentRating: Rating
  tools: { toolId: number | null; fit: 'great' | 'good' }[]
  coverMediaId: number | null
  referenceRequired: boolean
  referenceNote: string
  referenceMediaId: number | null
  promptText: string
  steps: { label: string; note: string; promptText: string; exampleMediaId: number | null }[]
  examples: { mediaId: number | null; note: string }[]
  quickAnswer: string
  articleHeading: string
  articleHtml: string
  faqs: { question: string; answer: string }[]
  relatedIds: number[]
  seoTitle: string
  seoDescription: string
  verifiedBy: number | null
  lastVerified: string | null
}

export const emptyInput = (): PromptInput => ({
  title: '', blurb: '', categoryId: null, styleId: null, contentTypeId: null, contentRating: 'general', tools: [],
  coverMediaId: null, referenceRequired: false, referenceNote: '', referenceMediaId: null, promptText: '', steps: [],
  examples: [], quickAnswer: '', articleHeading: '', articleHtml: '', faqs: [], relatedIds: [], seoTitle: '',
  seoDescription: '', verifiedBy: null, lastVerified: null,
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

export function parsePromptInput(json: string): PromptInput | null {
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
    blurb: text(data.blurb),
    categoryId: idOf(data.categoryId),
    styleId: idOf(data.styleId),
    contentTypeId: idOf(data.contentTypeId),
    contentRating: data.contentRating === 'teen' || data.contentRating === 'mature' ? data.contentRating : 'general',
    tools: objects(data.tools).map((row) => ({ toolId: idOf(row.toolId), fit: row.fit === 'great' ? 'great' : 'good' })),
    coverMediaId: idOf(data.coverMediaId),
    referenceRequired: Boolean(data.referenceRequired),
    referenceNote: text(data.referenceNote),
    referenceMediaId: idOf(data.referenceMediaId),
    promptText: raw(data.promptText),
    steps: objects(data.steps).map((row) => ({ label: text(row.label), note: text(row.note), promptText: raw(row.promptText), exampleMediaId: idOf(row.exampleMediaId) })),
    examples: objects(data.examples).map((row) => ({ mediaId: idOf(row.mediaId), note: text(row.note) })),
    quickAnswer: text(data.quickAnswer),
    articleHeading: text(data.articleHeading),
    articleHtml: raw(data.articleHtml),
    faqs: objects(data.faqs).map((row) => ({ question: text(row.question), answer: text(row.answer) })),
    relatedIds: (Array.isArray(data.relatedIds) ? data.relatedIds : []).flatMap((value) => idOf(value) ?? []),
    seoTitle: text(data.seoTitle),
    seoDescription: text(data.seoDescription),
    verifiedBy: idOf(data.verifiedBy),
    lastVerified: text(data.lastVerified) || null,
  }
}

// ---- rules ---------------------------------------------------------------------

function problem(input: PromptInput, live: boolean, unpublishing: boolean, usesSteps: boolean): string | null {
  if (!input.title) return 'Title is required.'
  if (unpublishing) return null
  if (!input.blurb) return 'Blurb is required.'
  if (!input.categoryId) return 'Choose a subject.'
  if (!input.styleId) return 'Choose an art style.'
  if (!input.contentTypeId) return 'Choose a content type.'
  if (!input.tools.some((row) => row.toolId)) return 'Add at least one tool.'
  if (!live) return null
  if (usesSteps) {
    const steps = input.steps.filter((step) => step.label || step.note || step.promptText)
    if (steps.length === 0) return 'Add at least one step before publishing a chain.'
    if (steps.some((step) => !step.label || !step.note || !step.promptText.trim())) {
      return 'Every step needs a label, a note, and prompt text before publishing.'
    }
  }
  if (input.faqs.some((faq) => Boolean(faq.question) !== Boolean(faq.answer))) return 'Each FAQ needs both a question and an answer.'
  if (input.examples.some((row) => !row.mediaId && row.note)) return 'Example results need an image.'
  return null
}

const validDate = (value: string | null) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

export async function savePrompt(
  id: number | null,
  input: PromptInput,
  intent: Intent,
  now = new Date(),
): Promise<{ id: number; slug: string; status: Status }> {
  const db = getDb()
  const [existing] = id ? await db.select().from(prompts).where(eq(prompts.id, id)) : []
  if (id && !existing) throw new AdminError('This prompt no longer exists.')

  const [type] = input.contentTypeId ? await db.select().from(contentTypes).where(eq(contentTypes.id, input.contentTypeId)) : []
  // There is no version history, so saving a live prompt changes the live page: it stays published.
  const status: Status = intent === 'publish' || (intent === 'draft' && existing?.status === 'published') ? 'published' : 'draft'
  const wrong = problem(input, status === 'published', intent === 'unpublish', Boolean(type?.usesSteps))
  if (wrong) throw new AdminError(wrong)

  // Published once means the address is public: it never changes again.
  const slug =
    existing?.publishedAt && existing.slug
      ? existing.slug
      : await freeSlug(slugify(input.title) || 'prompt', async (candidate) => {
          const same = eq(prompts.slug, candidate)
          const [row] = await db.select({ id: prompts.id }).from(prompts).where(id ? and(same, ne(prompts.id, id)) : same).limit(1)
          return Boolean(row)
        })

  const newVerifier = input.verifiedBy !== null && input.verifiedBy !== (existing?.verifiedBy ?? null)
  const values = {
    title: input.title,
    slug,
    blurb: input.blurb || null,
    categoryId: input.categoryId,
    styleId: input.styleId,
    contentTypeId: input.contentTypeId,
    contentRating: input.contentRating,
    coverMediaId: input.coverMediaId,
    referenceRequired: input.referenceRequired,
    referenceNote: input.referenceRequired ? input.referenceNote || null : null,
    referenceMediaId: input.referenceMediaId,
    promptText: input.promptText || null,
    quickAnswer: input.quickAnswer || null,
    articleHeading: input.articleHeading || null,
    articleHtml: sanitizeRichText(input.articleHtml) || null,
    seoTitle: input.seoTitle.slice(0, 60) || null,
    seoDescription: input.seoDescription.slice(0, 160) || null,
    verifiedBy: input.verifiedBy,
    lastVerified: newVerifier ? now : validDate(input.lastVerified),
    status,
    publishedAt: existing?.publishedAt ?? (status === 'published' ? now : null),
    updatedAt: now,
  }

  const saved = await db.transaction(async (tx) => {
    const promptId = existing
      ? (await tx.update(prompts).set(values).where(eq(prompts.id, existing.id)).returning({ id: prompts.id }))[0].id
      : (await tx.insert(prompts).values({ ...values, createdAt: now }).returning({ id: prompts.id }))[0].id

    for (const table of [promptTools, promptSteps, promptExamples, promptFaqs, promptRelated]) {
      await tx.delete(table).where(eq(table.promptId, promptId))
    }
    const numbered = <T>(rowsIn: T[]) => rowsIn.map((row, position) => ({ ...row, promptId, position }))

    const toolRows = numbered(input.tools.flatMap((row) => (row.toolId ? [{ toolId: row.toolId, fit: row.fit }] : [])))
    const stepRows = numbered(input.steps.filter((step) => step.label || step.note || step.promptText || step.exampleMediaId))
    const exampleRows = numbered(input.examples.filter((row) => row.mediaId))
    const faqRows = numbered(input.faqs.filter((faq) => faq.question && faq.answer))
    const wanted = [...new Set(input.relatedIds)].filter((related) => related !== promptId)
    const known = wanted.length ? new Set((await tx.select({ id: prompts.id }).from(prompts).where(inArray(prompts.id, wanted))).map((row) => row.id)) : new Set<number>()
    const relatedRows = numbered(wanted.filter((related) => known.has(related)).map((relatedPromptId) => ({ relatedPromptId })))

    if (toolRows.length) await tx.insert(promptTools).values(toolRows)
    if (stepRows.length) await tx.insert(promptSteps).values(stepRows)
    if (exampleRows.length) await tx.insert(promptExamples).values(exampleRows)
    if (faqRows.length) await tx.insert(promptFaqs).values(faqRows)
    if (relatedRows.length) await tx.insert(promptRelated).values(relatedRows)
    return promptId
  })
  return { id: saved, slug, status }
}

export async function deletePrompt(id: number): Promise<void> {
  const db = getDb()
  const used = await db.selectDistinct({ title: guides.title }).from(guideBlocks).innerJoin(guides, eq(guides.id, guideBlocks.guideId)).where(eq(guideBlocks.promptId, id))
  if (used.length > 0) {
    throw new AdminError(`This prompt is shown in ${used.map((row) => `the guide “${row.title}”`).join(', ')}. Remove it there first.`)
  }
  await db.delete(prompts).where(eq(prompts.id, id))
}

// ---- loading -------------------------------------------------------------------

export type LoadedPrompt = {
  id: number
  slug: string | null
  status: Status
  publishedAt: string | null
  input: PromptInput
  media: MediaCard[]
  related: { id: number; title: string; status: Status }[]
}

export async function loadPrompt(id: number): Promise<LoadedPrompt | null> {
  const db = getDb()
  const [row] = await db.select().from(prompts).where(eq(prompts.id, id))
  if (!row) return null
  const [toolRows, stepRows, exampleRows, faqRows, relatedRows] = await Promise.all([
    db.select().from(promptTools).where(eq(promptTools.promptId, id)).orderBy(asc(promptTools.position)),
    db.select().from(promptSteps).where(eq(promptSteps.promptId, id)).orderBy(asc(promptSteps.position)),
    db.select().from(promptExamples).where(eq(promptExamples.promptId, id)).orderBy(asc(promptExamples.position)),
    db.select().from(promptFaqs).where(eq(promptFaqs.promptId, id)).orderBy(asc(promptFaqs.position)),
    db
      .select({ id: prompts.id, title: prompts.title, status: prompts.status })
      .from(promptRelated)
      .innerJoin(prompts, eq(prompts.id, promptRelated.relatedPromptId))
      .where(eq(promptRelated.promptId, id))
      .orderBy(asc(promptRelated.position)),
  ])
  const mediaIds = [
    row.coverMediaId, row.referenceMediaId,
    ...stepRows.map((step) => step.exampleMediaId), ...exampleRows.map((example) => example.mediaId),
  ].filter((value): value is number => value !== null)
  const files = mediaIds.length ? await db.select().from(media).where(inArray(media.id, mediaIds)) : []

  return {
    id,
    slug: row.slug,
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    media: files.map(toCard),
    related: relatedRows,
    input: {
      title: row.title,
      blurb: row.blurb ?? '',
      categoryId: row.categoryId,
      styleId: row.styleId,
      contentTypeId: row.contentTypeId,
      contentRating: row.contentRating,
      tools: toolRows.map((tool) => ({ toolId: tool.toolId, fit: tool.fit })),
      coverMediaId: row.coverMediaId,
      referenceRequired: row.referenceRequired,
      referenceNote: row.referenceNote ?? '',
      referenceMediaId: row.referenceMediaId,
      promptText: row.promptText ?? '',
      steps: stepRows.map((step) => ({ label: step.label ?? '', note: step.note ?? '', promptText: step.promptText ?? '', exampleMediaId: step.exampleMediaId })),
      examples: exampleRows.map((example) => ({ mediaId: example.mediaId, note: example.note ?? '' })),
      quickAnswer: row.quickAnswer ?? '',
      articleHeading: row.articleHeading ?? '',
      articleHtml: row.articleHtml ?? '',
      faqs: faqRows.map((faq) => ({ question: faq.question ?? '', answer: faq.answer ?? '' })),
      relatedIds: relatedRows.map((related) => related.id),
      seoTitle: row.seoTitle ?? '',
      seoDescription: row.seoDescription ?? '',
      verifiedBy: row.verifiedBy,
      lastVerified: row.lastVerified?.toISOString() ?? null,
    },
  }
}

export const PAGE_SIZE = 20

export type PromptListItem = {
  id: number
  title: string
  slug: string | null
  status: Status
  category: string | null
  style: string | null
  isChain: boolean
  thumb: string | null
  updatedAt: string
}

export async function listPrompts({
  q = '', status, categoryId, styleId, chains = false, page = 1, limit = PAGE_SIZE,
}: { q?: string; status?: string; categoryId?: number; styleId?: number; chains?: boolean; page?: number; limit?: number }) {
  const db = getDb()
  const filters: (SQL | undefined)[] = [
    q.trim() ? containsWords(prompts.title, q.trim()) : undefined,
    status === 'draft' || status === 'published' ? eq(prompts.status, status) : undefined,
    categoryId ? eq(prompts.categoryId, categoryId) : undefined,
    styleId ? eq(prompts.styleId, styleId) : undefined,
    chains ? sql`${contentTypes.usesSteps} IS TRUE` : undefined,
  ]
  const where = and(...filters)
  const [{ total }] = await db.select({ total: count() }).from(prompts).leftJoin(contentTypes, eq(contentTypes.id, prompts.contentTypeId)).where(where)
  const rows = await db
    .select({ prompt: prompts, category: categories.name, style: styles.name, usesSteps: contentTypes.usesSteps, cover: media })
    .from(prompts)
    .leftJoin(categories, eq(categories.id, prompts.categoryId))
    .leftJoin(styles, eq(styles.id, prompts.styleId))
    .leftJoin(contentTypes, eq(contentTypes.id, prompts.contentTypeId))
    .leftJoin(media, eq(media.id, prompts.coverMediaId))
    .where(where)
    .orderBy(desc(prompts.updatedAt), desc(prompts.id))
    .limit(limit)
    .offset((Math.max(1, page) - 1) * limit)
  const docs: PromptListItem[] = rows.map((row) => ({
    id: row.prompt.id,
    title: row.prompt.title || `Prompt ${row.prompt.id}`,
    slug: row.prompt.slug,
    status: row.prompt.status,
    category: row.category,
    style: row.style,
    isChain: Boolean(row.usesSteps),
    thumb: row.cover ? toCard(row.cover).thumb : null,
    updatedAt: row.prompt.updatedAt.toISOString(),
  }))
  return { docs, totalDocs: total, totalPages: Math.max(1, Math.ceil(total / limit)), page: Math.max(1, page) }
}
