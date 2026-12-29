/**
 * Loads prompts with everything attached. Every public read goes through
 * findPublished, which always filters on status, so a draft cannot reach the site.
 */
import { and, asc, desc, eq, inArray, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb } from '@/db/client'
import {
  categories,
  contentTypes,
  media,
  promptExamples,
  promptFaqs,
  promptRelated,
  prompts,
  promptSteps,
  promptTools,
  styles,
  tools,
  users,
} from '@/db/schema'
import { toCategory, toContentType, toMedia, toStyle, toTool } from './records'
import type { PromptRecord } from './types'

const newestFirst = [desc(prompts.createdAt), desc(prompts.id)]

type Options = { where?: SQL; orderBy?: SQL[]; limit?: number }

export function findPublished(options: Options = {}): Promise<PromptRecord[]> {
  return load({ ...options, where: and(eq(prompts.status, 'published'), options.where) })
}

/** Draft or published, for the admin's preview only. Never use this on a public page. */
export async function findForPreview(id: number): Promise<PromptRecord | null> {
  return (await load({ where: eq(prompts.id, id), limit: 1 }))[0] ?? null
}

async function load(options: Options): Promise<PromptRecord[]> {
  const db = getDb()
  const cover = alias(media, 'cover')
  const reference = alias(media, 'reference')

  const query = db
    .select({
      prompt: prompts,
      category: categories,
      style: styles,
      contentType: contentTypes,
      cover,
      reference,
      verifiedByName: users.name,
    })
    .from(prompts)
    .innerJoin(categories, eq(categories.id, prompts.categoryId))
    .innerJoin(styles, eq(styles.id, prompts.styleId))
    .innerJoin(contentTypes, eq(contentTypes.id, prompts.contentTypeId))
    .leftJoin(cover, eq(cover.id, prompts.coverMediaId))
    .leftJoin(reference, eq(reference.id, prompts.referenceMediaId))
    .leftJoin(users, eq(users.id, prompts.verifiedBy))
    .where(options.where)
    .orderBy(...(options.orderBy ?? newestFirst))

  const rows = await (options.limit === undefined ? query : query.limit(options.limit))
  if (rows.length === 0) return []
  const ids = rows.map((row) => row.prompt.id)

  const [toolRows, stepRows, exampleRows, faqRows, relatedRows] = await Promise.all([
    db
      .select({ promptId: promptTools.promptId, fit: promptTools.fit, tool: tools })
      .from(promptTools)
      .innerJoin(tools, eq(tools.id, promptTools.toolId))
      .where(inArray(promptTools.promptId, ids))
      .orderBy(asc(promptTools.position)),
    db
      .select({ step: promptSteps, image: media })
      .from(promptSteps)
      .leftJoin(media, eq(media.id, promptSteps.exampleMediaId))
      .where(inArray(promptSteps.promptId, ids))
      .orderBy(asc(promptSteps.position)),
    db
      .select({ promptId: promptExamples.promptId, note: promptExamples.note, image: media })
      .from(promptExamples)
      .leftJoin(media, eq(media.id, promptExamples.mediaId))
      .where(inArray(promptExamples.promptId, ids))
      .orderBy(asc(promptExamples.position)),
    db.select().from(promptFaqs).where(inArray(promptFaqs.promptId, ids)).orderBy(asc(promptFaqs.position)),
    db.select().from(promptRelated).where(inArray(promptRelated.promptId, ids)).orderBy(asc(promptRelated.position)),
  ])

  return rows.map(({ prompt, category, style, contentType, cover, reference, verifiedByName }) => {
    const mine = <T,>(list: T[], idOf: (item: T) => number) => list.filter((item) => idOf(item) === prompt.id)
    return {
      id: prompt.id,
      title: prompt.title,
      // Both are set on every published row (the prompts_published_complete check); a draft may lack them.
      slug: prompt.slug ?? '',
      publishedAt: (prompt.publishedAt ?? prompt.createdAt).toISOString(),
      blurb: prompt.blurb ?? '',
      category: toCategory(category),
      style: toStyle(style),
      contentType: toContentType(contentType),
      usesSteps: contentType.usesSteps,
      tools: mine(toolRows, (row) => row.promptId).map((row) => ({ ...toTool(row.tool), fit: row.fit })),
      cover: toMedia(cover),
      referenceRequired: prompt.referenceRequired,
      referenceNote: prompt.referenceNote,
      referenceImage: toMedia(reference),
      promptText: prompt.promptText,
      steps: mine(stepRows, (row) => row.step.promptId).map(({ step, image }) => ({
        label: step.label ?? '',
        note: step.note ?? '',
        promptText: step.promptText ?? '',
        image: toMedia(image),
      })),
      examples: mine(exampleRows, (row) => row.promptId).map((row) => ({ image: toMedia(row.image), note: row.note })),
      faqs: mine(faqRows, (row) => row.promptId).map((row) => ({ question: row.question ?? '', answer: row.answer ?? '' })),
      relatedIds: mine(relatedRows, (row) => row.promptId).map((row) => row.relatedPromptId),
      quickAnswer: prompt.quickAnswer,
      articleHeading: prompt.articleHeading,
      articleHtml: prompt.articleHtml,
      seoTitle: prompt.seoTitle,
      seoDescription: prompt.seoDescription,
      contentRating: prompt.contentRating,
      verifiedByName,
      lastVerified: prompt.lastVerified?.toISOString() ?? null,
      createdAt: prompt.createdAt.toISOString(),
      updatedAt: prompt.updatedAt.toISOString(),
    }
  })
}
