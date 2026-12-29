/** What visitors have sent: contact messages and prompt submissions. No Next imports. */
import { and, asc, count, desc, eq, ne } from 'drizzle-orm'
import { getDb } from '@/db/client'
import {
  categories, contactMessages, contentTypes, promptExamples, prompts, promptSteps, promptSubmissions, promptTools, styles,
  submissionImages, tools,
} from '@/db/schema'
import { clearOldAddresses } from '@/lib/forms/guard'
import { uploadImage } from '@/lib/media/library'
import { freeSlug, slugify } from '@/lib/slug'
import { AdminError } from './errors'

export const INBOX_PAGE = 20
export const MESSAGE_STATES = ['new', 'read', 'spam'] as const
export const SUBMISSION_STATES = ['pending', 'approved', 'rejected'] as const
export type MessageState = (typeof MESSAGE_STATES)[number]
export type SubmissionState = (typeof SUBMISSION_STATES)[number]

export async function waitingCounts(): Promise<{ messages: number; submissions: number }> {
  const db = getDb()
  const [[messages], [submissions]] = await Promise.all([
    db.select({ n: count() }).from(contactMessages).where(eq(contactMessages.state, 'new')),
    db.select({ n: count() }).from(promptSubmissions).where(eq(promptSubmissions.state, 'pending')),
  ])
  return { messages: messages.n, submissions: submissions.n }
}

const paged = <T>(docs: T[], total: number, page: number) => ({ docs, totalDocs: total, totalPages: Math.max(1, Math.ceil(total / INBOX_PAGE)), page })

// ---- messages ------------------------------------------------------------------

export async function listMessages(state: MessageState, page: number) {
  await clearOldAddresses()
  const db = getDb()
  const where = eq(contactMessages.state, state)
  const [{ total }] = await db.select({ total: count() }).from(contactMessages).where(where)
  const docs = await db
    .select({
      id: contactMessages.id, name: contactMessages.name, email: contactMessages.email, reason: contactMessages.reason,
      message: contactMessages.message, state: contactMessages.state, createdAt: contactMessages.createdAt,
    })
    .from(contactMessages)
    .where(where)
    .orderBy(desc(contactMessages.createdAt), desc(contactMessages.id))
    .limit(INBOX_PAGE)
    .offset((Math.max(1, page) - 1) * INBOX_PAGE)
  return paged(docs, total, Math.max(1, page))
}

export async function setMessageState(id: number, state: MessageState): Promise<void> {
  await getDb().update(contactMessages).set({ state }).where(eq(contactMessages.id, id))
}

export async function deleteMessage(id: number): Promise<void> {
  await getDb().delete(contactMessages).where(eq(contactMessages.id, id))
}

// ---- submissions ---------------------------------------------------------------

const submissionColumns = {
  id: promptSubmissions.id, title: promptSubmissions.title, promptText: promptSubmissions.promptText,
  isChain: promptSubmissions.isChain, email: promptSubmissions.email, state: promptSubmissions.state,
  promptId: promptSubmissions.promptId, createdAt: promptSubmissions.createdAt,
  category: categories.name, tool: tools.name, style: styles.name, imageId: submissionImages.id,
}

const submissions = () =>
  getDb()
    .select(submissionColumns)
    .from(promptSubmissions)
    .leftJoin(categories, eq(categories.id, promptSubmissions.categoryId))
    .leftJoin(tools, eq(tools.id, promptSubmissions.toolId))
    .leftJoin(styles, eq(styles.id, promptSubmissions.styleId))
    .leftJoin(submissionImages, eq(submissionImages.submissionId, promptSubmissions.id))

export async function listSubmissions(state: SubmissionState, page: number) {
  await clearOldAddresses()
  const where = eq(promptSubmissions.state, state)
  const [{ total }] = await getDb().select({ total: count() }).from(promptSubmissions).where(where)
  const docs = await submissions()
    .where(where)
    .orderBy(desc(promptSubmissions.createdAt), desc(promptSubmissions.id))
    .limit(INBOX_PAGE)
    .offset((Math.max(1, page) - 1) * INBOX_PAGE)
  return paged(docs, total, Math.max(1, page))
}

export async function getSubmission(id: number) {
  const [row] = await submissions().where(eq(promptSubmissions.id, id))
  return row ?? null
}

export async function submissionImage(imageId: number) {
  const [row] = await getDb().select({ data: submissionImages.data, mimeType: submissionImages.mimeType }).from(submissionImages).where(eq(submissionImages.id, imageId))
  return row ?? null
}

/** Makes a draft prompt from a submission and returns its id. Nothing is published. */
export async function approveSubmission(id: number, now = new Date()): Promise<number> {
  const db = getDb()
  // Claimed first, so a second click finds nothing left to approve.
  const [sent] = await db
    .update(promptSubmissions)
    .set({ state: 'approved' })
    .where(and(eq(promptSubmissions.id, id), eq(promptSubmissions.state, 'pending')))
    .returning()
  if (!sent) throw new AdminError('This submission has already been dealt with.')

  try {
    const [image] = await db.select().from(submissionImages).where(eq(submissionImages.submissionId, id))
    const media = image ? await uploadImage(image.data, `${slugify(sent.title) || 'submission'}.webp`, `${sent.title}: example result`) : null
    const [type] = await db.select({ id: contentTypes.id }).from(contentTypes).where(eq(contentTypes.usesSteps, sent.isChain)).orderBy(asc(contentTypes.sortOrder), asc(contentTypes.id)).limit(1)
    const slug = await freeSlug(slugify(sent.title) || 'prompt', async (candidate) => {
      const [row] = await db.select({ id: prompts.id }).from(prompts).where(eq(prompts.slug, candidate)).limit(1)
      return Boolean(row)
    })
    const lines = sent.promptText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)

    return await db.transaction(async (tx) => {
      const [{ promptId }] = await tx
        .insert(prompts)
        .values({
          title: sent.title, slug, categoryId: sent.categoryId, styleId: sent.styleId, contentTypeId: type?.id ?? null,
          coverMediaId: media?.id ?? null, promptText: sent.isChain ? null : sent.promptText, createdAt: now, updatedAt: now,
        })
        .returning({ promptId: prompts.id })
      if (sent.toolId) await tx.insert(promptTools).values({ promptId, position: 0, toolId: sent.toolId, fit: 'good' })
      if (media) await tx.insert(promptExamples).values({ promptId, position: 0, mediaId: media.id })
      if (sent.isChain && lines.length) {
        await tx.insert(promptSteps).values(lines.map((line, position) => ({ promptId, position, label: `Step ${position + 1}`, promptText: line })))
      }
      await tx.update(promptSubmissions).set({ promptId }).where(eq(promptSubmissions.id, id))
      await tx.delete(submissionImages).where(eq(submissionImages.submissionId, id))
      return promptId
    })
  } catch (error) {
    await db.update(promptSubmissions).set({ state: 'pending' }).where(eq(promptSubmissions.id, id))
    throw error
  }
}

export async function rejectSubmission(id: number): Promise<void> {
  const db = getDb()
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(promptSubmissions)
      .set({ state: 'rejected' })
      .where(and(eq(promptSubmissions.id, id), ne(promptSubmissions.state, 'approved')))
      .returning({ id: promptSubmissions.id })
    if (changed.length) await tx.delete(submissionImages).where(eq(submissionImages.submissionId, id))
  })
}

export async function deleteSubmission(id: number): Promise<void> {
  await getDb().delete(promptSubmissions).where(eq(promptSubmissions.id, id))
}
