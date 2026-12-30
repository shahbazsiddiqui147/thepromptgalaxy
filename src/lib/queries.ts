import { cache } from 'react'
import { and, asc, count, desc, eq, exists, ilike, inArray, or, type SQL, type AnyColumn } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { adSettings, categories, contentTypes, media, prompts, promptTools, savedPrompts, siteSettings, styles, tools } from '@/db/schema'
import { findPublished } from './content/prompts'
import { toCategory, toMedia, toStyle, toTool } from './content/records'
import { getGuideIndex } from './guides'
import type { AdSettings, CategoryRecord, PromptRecord, SiteSettings, StyleRecord, ToolRecord } from './content/types'
import type { SiteIndexData } from './siteIndex'

export const MIN_PROMPTS_FOR_COMBO_PAGE = 3

const published = eq(prompts.status, 'published')

export const getAdSettings = cache(async (): Promise<AdSettings> => {
  const [row] = await getDb().select().from(adSettings).limit(1)
  return {
    enabled: row?.enabled ?? false,
    leaderboardCode: row?.leaderboardCode ?? null,
    inContentCode: row?.inContentCode ?? null,
    sidebarCode: row?.sidebarCode ?? null,
  }
})

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const db = getDb()
  const [row] = await db.select().from(siteSettings).limit(1)
  const find = async (id: number | null | undefined) => {
    if (!id) return null
    const [file] = await db.select().from(media).where(eq(media.id, id))
    return toMedia(file ?? null)
  }
  const [logo, favicon] = await Promise.all([find(row?.logoMediaId), find(row?.faviconMediaId)])
  return { logo, favicon }
})

export async function getSubjects(): Promise<CategoryRecord[]> {
  const rows = await getDb().select().from(categories).orderBy(asc(categories.sortOrder), desc(categories.createdAt))
  return rows.map(toCategory)
}

export async function getSubjectsWithCounts(): Promise<(CategoryRecord & { promptCount: number })[]> {
  const [subjects, counts] = await Promise.all([
    getSubjects(),
    getDb().select({ id: prompts.categoryId, total: count() }).from(prompts).where(published).groupBy(prompts.categoryId),
  ])
  const byId = new Map(counts.map((row) => [row.id, row.total]))
  return subjects.map((subject) => ({ ...subject, promptCount: byId.get(subject.id) ?? 0 }))
}

export async function getArtStyles(): Promise<StyleRecord[]> {
  const rows = await getDb().select().from(styles).orderBy(asc(styles.sortOrder), desc(styles.createdAt))
  return rows.map(toStyle)
}

export async function getTools(): Promise<ToolRecord[]> {
  const rows = await getDb().select().from(tools).where(eq(tools.active, true)).orderBy(asc(tools.sortOrder), desc(tools.createdAt))
  return rows.map(toTool)
}

export const getSubjectBySlug = cache(async (slug: string): Promise<CategoryRecord | null> => {
  const [row] = await getDb().select().from(categories).where(eq(categories.slug, slug)).limit(1)
  return row ? toCategory(row) : null
})

export const getArtStyleBySlug = cache(async (slug: string): Promise<StyleRecord | null> => {
  const [row] = await getDb().select().from(styles).where(eq(styles.slug, slug)).limit(1)
  return row ? toStyle(row) : null
})

export const getToolBySlug = cache(async (slug: string): Promise<ToolRecord | null> => {
  const [row] = await getDb().select().from(tools).where(eq(tools.slug, slug)).limit(1)
  return row ? toTool(row) : null
})

/** A condition on prompts that list the given tool. */
export function usesTool(toolId: number): SQL {
  const listed = getDb()
    .select({ id: promptTools.promptId })
    .from(promptTools)
    .where(and(eq(promptTools.promptId, prompts.id), eq(promptTools.toolId, toolId)))
  return exists(listed)
}

export function getPromptsBySubject(subjectId: number): Promise<PromptRecord[]> {
  return findPublished({ where: eq(prompts.categoryId, subjectId), limit: 100 })
}

export function getPromptsByArtStyle(artStyleId: number): Promise<PromptRecord[]> {
  return findPublished({ where: eq(prompts.styleId, artStyleId), limit: 100 })
}

export function getPromptsByTool(toolId: number): Promise<PromptRecord[]> {
  return findPublished({ where: usesTool(toolId), limit: 100 })
}

export const getPromptsBySubjectAndStyle = cache(async (subjectId: number, artStyleId: number): Promise<PromptRecord[]> =>
  findPublished({ where: and(eq(prompts.categoryId, subjectId), eq(prompts.styleId, artStyleId)), limit: 100 }),
)

export function getChainPrompts(): Promise<PromptRecord[]> {
  // findPublished joins each prompt's content type.
  return findPublished({ where: eq(contentTypes.usesSteps, true), limit: 100 })
}

export async function countPublishedPrompts(field: 'subject' | 'artStyle' | 'tools.tool', id: number): Promise<number> {
  const match = field === 'subject' ? eq(prompts.categoryId, id) : field === 'artStyle' ? eq(prompts.styleId, id) : usesTool(id)
  const [row] = await getDb().select({ total: count() }).from(prompts).where(and(published, match))
  return row.total
}

export function getRecentPrompts(limit = 8): Promise<PromptRecord[]> {
  return findPublished({ limit })
}

export async function getPromptsByIds(ids: number[]): Promise<PromptRecord[]> {
  if (ids.length === 0) return []
  return findPublished({ where: inArray(prompts.id, ids), limit: 100 })
}

export async function getPromptById(id: number): Promise<PromptRecord | null> {
  const [prompt] = await findPublished({ where: eq(prompts.id, id), limit: 1 })
  return prompt ?? null
}

export const getPromptBySlug = cache(async (slug: string): Promise<PromptRecord | null> => {
  const [prompt] = await findPublished({ where: eq(prompts.slug, slug), limit: 1 })
  return prompt ?? null
})

/** Every space-separated word must appear, in any order, ignoring case. */
export function containsWords(column: AnyColumn, query: string): SQL {
  const escape = (word: string) => word.replace(/[%_\\]/g, '\\$&')
  return and(...query.split(' ').map((word) => ilike(column, `%${escape(word)}%`)))!
}

export function searchPrompts(query: string): Promise<PromptRecord[]> {
  return findPublished({ where: or(containsWords(prompts.title, query), containsWords(prompts.blurb, query)), limit: 100 })
}

// Public, non-personal aggregate -- safe to compute in a static/ISR page body.
export async function getSavedCount(promptId: number): Promise<number> {
  const [row] = await getDb().select({ total: count() }).from(savedPrompts).where(eq(savedPrompts.promptId, promptId))
  return row.total
}

export const getLibraryStats = cache(async () => {
  const db = getDb()
  const [[promptRow], [categoryRow], [toolRow]] = await Promise.all([
    db.select({ total: count() }).from(prompts).where(published),
    db.select({ total: count() }).from(categories),
    db.select({ total: count() }).from(tools).where(eq(tools.active, true)),
  ])
  return { promptCount: promptRow.total, subjectCount: categoryRow.total, toolCount: toolRow.total }
})

export const getSaveCountMap = cache(async (): Promise<Record<number, number>> => {
  const rows = await getDb().select({ id: savedPrompts.promptId, total: count() }).from(savedPrompts).groupBy(savedPrompts.promptId)
  return Object.fromEntries(rows.map((row) => [row.id, row.total]))
})

export function getPublishedPrompts(limit = 500): Promise<PromptRecord[]> {
  return findPublished({ limit })
}

// Everything /sitemap.xml and /llms.txt list. Prompts are filtered to published ones.
export const getSiteIndexData = cache(async (): Promise<SiteIndexData> => {
  const [subjects, toolList, styleList, promptList, guides] = await Promise.all([getSubjects(), getTools(), getArtStyles(), findPublished(), getGuideIndex()])

  const taxonomy = (items: { name: string; slug: string; description?: string | null; updatedAt: string }[]) =>
    items.map(({ name, slug, description, updatedAt }) => ({ name, slug, description, updatedAt }))

  return {
    guides,
    subjects: taxonomy(subjects),
    tools: taxonomy(toolList),
    styles: taxonomy(styleList),
    prompts: promptList.map((prompt) => ({
      title: prompt.title,
      slug: prompt.slug,
      summary: prompt.quickAnswer || prompt.blurb || '',
      subjectSlug: prompt.category.slug,
      styleSlug: prompt.style.slug,
      toolSlugs: prompt.tools.map((tool) => tool.slug),
      isChain: prompt.usesSteps,
      updatedAt: prompt.updatedAt,
    })),
  }
})
