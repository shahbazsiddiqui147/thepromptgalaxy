import { cache } from 'react'
import { getPayloadClient } from './payload-client'
import type { SiteIndexData } from './siteIndex'
import type { Subject, ArtStyle, Tool, Prompt } from '@/payload-types'

export const MIN_PROMPTS_FOR_COMBO_PAGE = 3

// Payload's Local API defaults `overrideAccess` to true, bypassing each collection's
// `access.read` control entirely -- every query below must filter status itself.
const PUBLISHED = { _status: { equals: 'published' } } as const

export const getAdSettings = cache(async () => {
  const payload = await getPayloadClient()
  return payload.findGlobal({ slug: 'ad-settings' })
})

export const getSiteSettings = cache(async () => {
  const payload = await getPayloadClient()
  return payload.findGlobal({ slug: 'site-settings' })
})

export async function getSubjects(): Promise<Subject[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'subjects', limit: 100, sort: 'sortOrder' })
  return result.docs
}

// This site has a small (single-digit) number of subjects, so running one
// `count` query per subject in parallel is fine -- no need for a fancier
// aggregate query.
export async function getSubjectsWithCounts(): Promise<(Subject & { promptCount: number })[]> {
  const payload = await getPayloadClient()
  const subjects = await getSubjects()
  const counts = await Promise.all(
    subjects.map((subject) =>
      payload.count({
        collection: 'prompts',
        where: { and: [{ subject: { equals: subject.id } }, PUBLISHED] },
      }),
    ),
  )
  return subjects.map((subject, i) => ({ ...subject, promptCount: counts[i].totalDocs }))
}

export async function getArtStyles(): Promise<ArtStyle[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'art-styles', limit: 100, sort: 'sortOrder' })
  return result.docs
}

export async function getTools(): Promise<Tool[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'tools',
    where: { active: { equals: true } },
    limit: 100,
    sort: 'sortOrder',
  })
  return result.docs
}

export const getSubjectBySlug = cache(async (slug: string): Promise<Subject | null> => {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'subjects',
    where: { slug: { equals: slug } },
    limit: 1,
  })
  return result.docs[0] ?? null
})

export const getArtStyleBySlug = cache(async (slug: string): Promise<ArtStyle | null> => {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'art-styles',
    where: { slug: { equals: slug } },
    limit: 1,
  })
  return result.docs[0] ?? null
})

export const getToolBySlug = cache(async (slug: string): Promise<Tool | null> => {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'tools',
    where: { slug: { equals: slug } },
    limit: 1,
  })
  return result.docs[0] ?? null
})

export async function getPromptsBySubject(subjectId: number): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ subject: { equals: subjectId } }, PUBLISHED] },
    depth: 2,
    sort: '-createdAt',
    limit: 100,
  })
  return result.docs
}

export async function getPromptsByArtStyle(artStyleId: number): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ artStyle: { equals: artStyleId } }, PUBLISHED] },
    depth: 2,
    sort: '-createdAt',
    limit: 100,
  })
  return result.docs
}

export async function getPromptsByTool(toolId: number): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ 'tools.tool': { equals: toolId } }, PUBLISHED] },
    depth: 2,
    sort: '-createdAt',
    limit: 100,
  })
  return result.docs
}

export const getPromptsBySubjectAndStyle = cache(
  async (subjectId: number, artStyleId: number): Promise<Prompt[]> => {
    const payload = await getPayloadClient()
    const result = await payload.find({
      collection: 'prompts',
      where: {
        and: [
          { subject: { equals: subjectId } },
          { artStyle: { equals: artStyleId } },
          PUBLISHED,
        ],
      },
      depth: 2,
      sort: '-createdAt',
      limit: 100,
    })
    return result.docs
  },
)

export async function getChainPrompts(): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: {
      and: [{ contentTypeUsesSteps: { equals: true } }, PUBLISHED],
    },
    depth: 2,
    sort: '-createdAt',
    limit: 100,
  })
  return result.docs
}

export async function countPublishedPrompts(field: 'subject' | 'artStyle' | 'tools.tool', id: number): Promise<number> {
  const payload = await getPayloadClient()
  const result = await payload.count({ collection: 'prompts', where: { and: [{ [field]: { equals: id } }, PUBLISHED] } })
  return result.totalDocs
}

export async function getRecentPrompts(limit = 8): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: PUBLISHED,
    depth: 2,
    sort: '-createdAt',
    limit,
  })
  return result.docs
}

export async function getPromptsByIds(ids: number[]): Promise<Prompt[]> {
  if (ids.length === 0) return []
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ id: { in: ids } }, PUBLISHED] },
    depth: 2,
    limit: 100,
  })
  return result.docs
}

export const getPromptBySlug = cache(async (slug: string): Promise<Prompt | null> => {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: { and: [{ slug: { equals: slug } }, PUBLISHED] },
    depth: 2,
    limit: 1,
  })
  return result.docs[0] ?? null
})

function escapeLikeQuery(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&')
}

export async function searchPrompts(query: string): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const escaped = escapeLikeQuery(query)
  const result = await payload.find({
    collection: 'prompts',
    where: {
      and: [
        PUBLISHED,
        {
          or: [{ title: { like: escaped } }, { blurb: { like: escaped } }],
        },
      ],
    },
    depth: 2,
    sort: '-createdAt',
    limit: 100,
  })
  return result.docs
}

// Public, non-personal aggregate -- safe to compute in a static/ISR page body.
export async function getSavedCount(promptId: number): Promise<number> {
  const payload = await getPayloadClient()
  const result = await payload.count({
    collection: 'customers',
    where: { savedPrompts: { equals: promptId } },
  })
  return result.totalDocs
}

// All-time popularity ranking, NOT a genuine rolling "this week" window --
// there's no per-save timestamp anywhere in the schema (Customers.savedPrompts
// only records current membership, not when each save happened). Building a
// real weekly-trending window would need a new schema (e.g. a join collection
// with timestamps), which is out of scope here. Label this honestly wherever
// it's rendered -- don't claim real-time/weekly windowing.
export async function getTrendingPrompts(limit = 10): Promise<{ prompt: Prompt; saveCount: number }[]> {
  const payload = await getPayloadClient()
  const [promptsResult, customersResult] = await Promise.all([
    payload.find({ collection: 'prompts', where: PUBLISHED, depth: 2, limit: 200 }),
    payload.find({ collection: 'customers', limit: 1000, depth: 0 }),
  ])
  const counts = new Map<number, number>()
  for (const customer of customersResult.docs) {
    for (const saved of customer.savedPrompts ?? []) {
      const id = typeof saved === 'object' && saved !== null ? saved.id : saved
      if (typeof id === 'number') counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  return promptsResult.docs
    .map((prompt) => ({ prompt, saveCount: counts.get(prompt.id) ?? 0 }))
    .sort((a, b) => b.saveCount - a.saveCount)
    .slice(0, limit)
}

export const getLibraryStats = cache(async () => {
  const payload = await getPayloadClient()
  const [prompts, subjects, tools] = await Promise.all([
    payload.count({ collection: 'prompts', where: PUBLISHED }),
    payload.count({ collection: 'subjects' }),
    payload.count({ collection: 'tools', where: { active: { equals: true } } }),
  ])
  return {
    promptCount: prompts.totalDocs,
    subjectCount: subjects.totalDocs,
    toolCount: tools.totalDocs,
  }
})

export const getSaveCountMap = cache(async (): Promise<Record<number, number>> => {
  const payload = await getPayloadClient()
  const customersResult = await payload.find({ collection: 'customers', limit: 1000, depth: 0 })
  const counts: Record<number, number> = {}
  for (const customer of customersResult.docs) {
    for (const saved of customer.savedPrompts ?? []) {
      const id = typeof saved === 'object' && saved !== null ? saved.id : saved
      if (typeof id === 'number') counts[id] = (counts[id] ?? 0) + 1
    }
  }
  return counts
})

export async function getPublishedPrompts(limit = 500): Promise<Prompt[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'prompts',
    where: PUBLISHED,
    depth: 2,
    sort: '-createdAt',
    limit,
  })
  return result.docs
}

// Everything /sitemap.xml and /llms.txt list. Prompts are filtered to published ones.
export const getSiteIndexData = cache(async (): Promise<SiteIndexData> => {
  const payload = await getPayloadClient()
  const [subjects, tools, styles, prompts] = await Promise.all([
    payload.find({ collection: 'subjects', sort: 'sortOrder', depth: 0, pagination: false }),
    payload.find({ collection: 'tools', where: { active: { equals: true } }, sort: 'sortOrder', depth: 0, pagination: false }),
    payload.find({ collection: 'art-styles', sort: 'sortOrder', depth: 0, pagination: false }),
    payload.find({ collection: 'prompts', where: PUBLISHED, sort: '-createdAt', depth: 1, pagination: false }),
  ])

  const taxonomy = (docs: { name: string; slug?: string | null; description?: string | null; updatedAt: string }[]) =>
    docs.flatMap((doc) =>
      doc.slug ? [{ name: doc.name, slug: doc.slug, description: doc.description, updatedAt: doc.updatedAt }] : [],
    )

  return {
    subjects: taxonomy(subjects.docs),
    tools: taxonomy(tools.docs),
    styles: taxonomy(styles.docs),
    prompts: prompts.docs.flatMap((prompt) => {
      const subject = typeof prompt.subject === 'object' ? prompt.subject : null
      const style = typeof prompt.artStyle === 'object' ? prompt.artStyle : null
      if (!prompt.slug || !subject?.slug || !style?.slug) return []
      return [
        {
          title: prompt.title,
          slug: prompt.slug,
          summary: prompt.quickAnswer || prompt.blurb || '',
          subjectSlug: subject.slug,
          styleSlug: style.slug,
          toolSlugs: (prompt.tools ?? []).flatMap((entry) => (typeof entry.tool === 'object' && entry.tool?.slug ? [entry.tool.slug] : [])),
          isChain: Boolean(prompt.contentTypeUsesSteps),
          updatedAt: prompt.updatedAt,
        },
      ]
    }),
  }
})
