// Database reads for /api/v1. The Local API bypasses collection access rules,
// so every prompt query must go through visibleWhere().
import type { Where } from 'payload'
import { getPayloadClient } from '@/lib/payload-client'
import type { ArtStyle, Prompt, Subject, Tool } from '@/payload-types'
import { ApiError } from './http'
import { toDetail, toRef, toSummary } from './mappers'
import { allowedRatings, decodeCursor, encodeCursor, type MaxRating, type PromptsQuery } from './query'
import type { MetaResponse, PromptDetail, PromptSummary, TaxonomyDto, ToolDto } from './schemas'

/** Published, dated and within the requested rating. */
function visibleWhere(maxRating: MaxRating): Where[] {
  return [
    { _status: { equals: 'published' } },
    { publishedAt: { exists: true } },
    { contentRating: { in: allowedRatings(maxRating) } },
  ]
}

const relationId = (value: number | { id: number } | null | undefined): number | undefined =>
  typeof value === 'object' ? value?.id : value

type Counts = { categories: Map<number, number>; styles: Map<number, number>; tools: Map<number, number>; total: number }

/** One pass over the visible prompts instead of one count query per taxonomy entry. */
async function promptCounts(maxRating: MaxRating): Promise<Counts> {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'prompts',
    where: { and: visibleWhere(maxRating) },
    depth: 0,
    pagination: false,
    select: { subject: true, artStyle: true, tools: true },
  })
  const counts: Counts = { categories: new Map(), styles: new Map(), tools: new Map(), total: docs.length }
  const add = (map: Map<number, number>, key: number | undefined) => {
    if (key !== undefined) map.set(key, (map.get(key) ?? 0) + 1)
  }
  for (const prompt of docs as Prompt[]) {
    add(counts.categories, relationId(prompt.subject))
    add(counts.styles, relationId(prompt.artStyle))
    for (const toolId of new Set((prompt.tools ?? []).map((entry) => relationId(entry.tool)))) add(counts.tools, toolId)
  }
  return counts
}

async function findTaxonomy(collection: 'subjects' | 'art-styles'): Promise<(Subject | ArtStyle)[]> {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({ collection, depth: 0, pagination: false, sort: ['sortOrder', 'name'] })
  return docs
}

async function findTools(): Promise<Tool[]> {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'tools',
    where: { active: { equals: true } },
    depth: 0,
    pagination: false,
    sort: ['sortOrder', 'name'],
  })
  return docs
}

function toTaxonomy(docs: (Subject | ArtStyle)[], counts: Map<number, number>): TaxonomyDto[] {
  return docs.flatMap((doc) => {
    const base = toRef(doc)
    return base
      ? [{ ...base, colorHex: doc.colorHex || null, sortOrder: doc.sortOrder ?? 0, promptCount: counts.get(doc.id) ?? 0 }]
      : []
  })
}

export async function listCategories(maxRating: MaxRating): Promise<TaxonomyDto[]> {
  const [docs, counts] = await Promise.all([findTaxonomy('subjects'), promptCounts(maxRating)])
  return toTaxonomy(docs, counts.categories)
}

export async function listStyles(maxRating: MaxRating): Promise<TaxonomyDto[]> {
  const [docs, counts] = await Promise.all([findTaxonomy('art-styles'), promptCounts(maxRating)])
  return toTaxonomy(docs, counts.styles)
}

export async function listTools(maxRating: MaxRating): Promise<ToolDto[]> {
  const [docs, counts] = await Promise.all([findTools(), promptCounts(maxRating)])
  return docs.flatMap((doc) => {
    const base = toRef(doc)
    return base
      ? [
          {
            ...base,
            vendor: doc.vendor || null,
            supportsReferenceImage: Boolean(doc.supportsReferenceImage),
            sortOrder: doc.sortOrder ?? 0,
            promptCount: counts.tools.get(doc.id) ?? 0,
          },
        ]
      : []
  })
}

export async function getMeta(maxRating: MaxRating): Promise<MetaResponse['data']> {
  const payload = await getPayloadClient()
  const [counts, tools, styles, categories, contentTypes] = await Promise.all([
    promptCounts(maxRating),
    findTools(),
    findTaxonomy('art-styles'),
    findTaxonomy('subjects'),
    payload.find({ collection: 'content-types', depth: 0, pagination: false, sort: ['sortOrder', 'name'] }),
  ])
  return {
    apiVersion: '1',
    minAppVersion: process.env.MIN_APP_VERSION || '0.0.0',
    maintenance: process.env.API_MAINTENANCE === 'true',
    counts: { prompts: counts.total, tools: tools.length, styles: styles.length, categories: categories.length },
    contentTypes: contentTypes.docs.flatMap((doc) => {
      const base = toRef(doc)
      return base ? [{ ...base, usesSteps: Boolean(doc.usesSteps) }] : []
    }),
  }
}

export async function listPrompts(query: PromptsQuery): Promise<{ data: PromptSummary[]; nextCursor: string | null }> {
  const payload = await getPayloadClient()
  const where: Where[] = visibleWhere(query.maxRating)
  if (query.tool) where.push({ 'tools.tool': { equals: query.tool } })
  if (query.category) where.push({ subject: { equals: query.category } })
  if (query.style) where.push({ artStyle: { equals: query.style } })
  if (query.contentType) where.push({ contentType: { equals: query.contentType } })
  if (query.reference === 'true') where.push({ referenceRequired: { equals: true } })
  if (query.reference === 'false') where.push({ referenceRequired: { not_equals: true } })
  if (query.q) {
    const escaped = query.q.replace(/[%_\\]/g, '\\$&')
    where.push({ or: [{ title: { like: escaped } }, { blurb: { like: escaped } }] })
  }
  if (query.cursor) {
    const after = decodeCursor(query.cursor)
    where.push({
      or: [
        { publishedAt: { less_than: after.publishedAt } },
        { and: [{ publishedAt: { equals: after.publishedAt } }, { id: { less_than: after.id } }] },
      ],
    })
  }

  // One extra row tells us whether there is a next page.
  const { docs } = await payload.find({
    collection: 'prompts',
    where: { and: where },
    sort: ['-publishedAt', '-id'],
    limit: query.limit + 1,
    depth: 1,
  })
  const page = docs.slice(0, query.limit)
  const last = page.at(-1)
  return {
    data: page.flatMap((doc) => toSummary(doc) ?? []),
    nextCursor:
      docs.length > query.limit && last?.publishedAt
        ? encodeCursor({ publishedAt: new Date(last.publishedAt).toISOString(), id: last.id })
        : null,
  }
}

export async function getPrompt(rawId: string, maxRating: MaxRating): Promise<PromptDetail> {
  const notFound = new ApiError(404, 'not_found', 'Prompt not found.')
  if (!/^\d{1,9}$/.test(rawId)) throw notFound
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'prompts',
    where: { and: [{ id: { equals: Number(rawId) } }, ...visibleWhere(maxRating)] },
    limit: 1,
    depth: 1,
  })
  const detail = docs[0] ? toDetail(docs[0]) : null
  if (!detail) throw notFound
  return detail
}
