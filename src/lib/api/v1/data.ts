// Database reads for /api/v1. Every prompt query goes through findPublished(),
// which only returns published rows, plus visible() for the content rating.
import { and, asc, count, desc, eq, inArray, lt, or, type SQL } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { categories, contentTypes, prompts, promptTools, styles, tools } from '@/db/schema'
import { findPublished } from '@/lib/content/prompts'
import { toCategory, toContentType, toStyle, toTool } from '@/lib/content/records'
import type { CategoryRecord, StyleRecord } from '@/lib/content/types'
import { containsWords, usesTool } from '@/lib/queries'
import { ApiError } from './http'
import { toDetail, toSummary } from './mappers'
import { allowedRatings, decodeCursor, encodeCursor, type MaxRating, type PromptsQuery } from './query'
import type { MetaResponse, PromptDetail, PromptSummary, TaxonomyDto, ToolDto } from './schemas'

/** Within the requested rating. Status is handled by findPublished() and published(). */
const visible = (maxRating: MaxRating): SQL => inArray(prompts.contentRating, allowedRatings(maxRating))

const published = (maxRating: MaxRating): SQL => and(eq(prompts.status, 'published'), visible(maxRating))!

type Counts = { categories: Map<number, number>; styles: Map<number, number>; tools: Map<number, number>; total: number }

async function promptCounts(maxRating: MaxRating): Promise<Counts> {
  const db = getDb()
  const where = published(maxRating)
  const [byCategory, byStyle, byTool] = await Promise.all([
    db.select({ id: prompts.categoryId, total: count() }).from(prompts).where(where).groupBy(prompts.categoryId),
    db.select({ id: prompts.styleId, total: count() }).from(prompts).where(where).groupBy(prompts.styleId),
    // A prompt that lists a tool twice still counts once.
    db
      .selectDistinct({ id: promptTools.toolId, promptId: promptTools.promptId })
      .from(promptTools)
      .innerJoin(prompts, eq(prompts.id, promptTools.promptId))
      .where(where),
  ])
  const toMap = (rows: { id: number | null; total: number }[]) => new Map(rows.map((row) => [row.id!, row.total]))
  const toolCounts = new Map<number, number>()
  for (const row of byTool) toolCounts.set(row.id, (toolCounts.get(row.id) ?? 0) + 1)
  return {
    categories: toMap(byCategory),
    styles: toMap(byStyle),
    tools: toolCounts,
    total: byCategory.reduce((sum, row) => sum + row.total, 0),
  }
}

async function findCategories(): Promise<CategoryRecord[]> {
  const rows = await getDb().select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name), desc(categories.createdAt))
  return rows.map(toCategory)
}

async function findStyles(): Promise<StyleRecord[]> {
  const rows = await getDb().select().from(styles).orderBy(asc(styles.sortOrder), asc(styles.name), desc(styles.createdAt))
  return rows.map(toStyle)
}

async function findTools() {
  const rows = await getDb()
    .select()
    .from(tools)
    .where(eq(tools.active, true))
    .orderBy(asc(tools.sortOrder), asc(tools.name), desc(tools.createdAt))
  return rows.map(toTool)
}

function toTaxonomy(records: (CategoryRecord | StyleRecord)[], counts: Map<number, number>): TaxonomyDto[] {
  return records.map(({ id, slug, name, colorHex, sortOrder }) => ({
    id,
    slug,
    name,
    colorHex: colorHex || null,
    sortOrder: sortOrder ?? 0,
    promptCount: counts.get(id) ?? 0,
  }))
}

export async function listCategories(maxRating: MaxRating): Promise<TaxonomyDto[]> {
  const [records, counts] = await Promise.all([findCategories(), promptCounts(maxRating)])
  return toTaxonomy(records, counts.categories)
}

export async function listStyles(maxRating: MaxRating): Promise<TaxonomyDto[]> {
  const [records, counts] = await Promise.all([findStyles(), promptCounts(maxRating)])
  return toTaxonomy(records, counts.styles)
}

export async function listTools(maxRating: MaxRating): Promise<ToolDto[]> {
  const [records, counts] = await Promise.all([findTools(), promptCounts(maxRating)])
  return records.map(({ id, slug, name, vendor, supportsReferenceImage, sortOrder }) => ({
    id,
    slug,
    name,
    vendor: vendor || null,
    supportsReferenceImage,
    sortOrder: sortOrder ?? 0,
    promptCount: counts.tools.get(id) ?? 0,
  }))
}

export async function getMeta(maxRating: MaxRating): Promise<MetaResponse['data']> {
  const [counts, toolList, styleList, categoryList, types] = await Promise.all([
    promptCounts(maxRating),
    findTools(),
    findStyles(),
    findCategories(),
    getDb().select().from(contentTypes).orderBy(asc(contentTypes.sortOrder), asc(contentTypes.name), desc(contentTypes.createdAt)),
  ])
  return {
    apiVersion: '1',
    minAppVersion: process.env.MIN_APP_VERSION || '0.0.0',
    maintenance: process.env.API_MAINTENANCE === 'true',
    counts: { prompts: counts.total, tools: toolList.length, styles: styleList.length, categories: categoryList.length },
    contentTypes: types.map(toContentType),
  }
}

export async function listPrompts(query: PromptsQuery): Promise<{ data: PromptSummary[]; nextCursor: string | null }> {
  const where: (SQL | undefined)[] = [visible(query.maxRating)]
  if (query.tool) where.push(usesTool(query.tool))
  if (query.category) where.push(eq(prompts.categoryId, query.category))
  if (query.style) where.push(eq(prompts.styleId, query.style))
  if (query.contentType) where.push(eq(prompts.contentTypeId, query.contentType))
  if (query.reference) where.push(eq(prompts.referenceRequired, query.reference === 'true'))
  if (query.q) where.push(or(containsWords(prompts.title, query.q), containsWords(prompts.blurb, query.q)))
  if (query.cursor) {
    const after = decodeCursor(query.cursor)
    const at = new Date(after.publishedAt)
    where.push(or(lt(prompts.publishedAt, at), and(eq(prompts.publishedAt, at), lt(prompts.id, after.id))))
  }

  // One extra row tells us whether there is a next page.
  const rows = await findPublished({
    where: and(...where),
    orderBy: [desc(prompts.publishedAt), desc(prompts.id)],
    limit: query.limit + 1,
  })
  const page = rows.slice(0, query.limit)
  const last = page.at(-1)
  return {
    data: page.map(toSummary),
    nextCursor: rows.length > query.limit && last ? encodeCursor({ publishedAt: last.publishedAt, id: last.id }) : null,
  }
}

export async function getPrompt(rawId: string, maxRating: MaxRating): Promise<PromptDetail> {
  const notFound = new ApiError(404, 'not_found', 'Prompt not found.')
  if (!/^\d{1,9}$/.test(rawId)) throw notFound
  const [prompt] = await findPublished({ where: and(eq(prompts.id, Number(rawId)), visible(maxRating)), limit: 1 })
  if (!prompt) throw notFound
  return toDetail(prompt)
}
