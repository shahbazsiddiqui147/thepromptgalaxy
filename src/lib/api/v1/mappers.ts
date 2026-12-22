// Payload documents -> v1 response shapes. Pure functions, no database access.
// Only fields listed here ever leave the server.
import { SITE_URL } from '@/lib/siteIndex'
import type { ArtStyle, ContentType, Media, Prompt, Subject, Tool } from '@/payload-types'
import type { Image, PromptDetail, PromptSummary, Ref } from './schemas'

type Rel<T> = number | T | null | undefined

function populated<T extends object>(value: Rel<T>): T | null {
  return value && typeof value === 'object' ? value : null
}

/**
 * Image URLs are always on our own domain, never the storage provider's, so
 * installed apps keep working when storage moves. With MEDIA_BASE_URL set
 * (media.thepromptgalaxy.com) the object name is appended to it; without it the
 * site's own /api/media/file/ route is used.
 */
export function mediaUrl(filename: string): string {
  const base = process.env.MEDIA_BASE_URL?.trim().replace(/\/+$/, '')
  const name = encodeURIComponent(filename)
  return base ? `${base}/${name}` : `${SITE_URL}/api/media/file/${name}`
}

export function toImage(value: Rel<Media>, fallbackAlt: string): Image | null {
  const media = populated<Media>(value)
  if (!media?.filename) return null
  const variant = (size: 'thumbnail' | 'card') => {
    const entry = media.sizes?.[size]
    if (!entry?.filename) return null
    return { url: mediaUrl(entry.filename), width: entry.width ?? null, height: entry.height ?? null }
  }
  return {
    url: mediaUrl(media.filename),
    width: media.width ?? null,
    height: media.height ?? null,
    alt: media.alt || fallbackAlt,
    thumbnail: variant('thumbnail'),
    card: variant('card'),
  }
}

export function toRef(value: Rel<Subject | ArtStyle | Tool | ContentType>): Ref | null {
  const doc = populated<Subject | ArtStyle | Tool | ContentType>(value)
  return doc?.slug ? { id: doc.id, slug: doc.slug, name: doc.name } : null
}

/** Returns null for a record the contract cannot represent (missing required data). */
export function toSummary(prompt: Prompt): PromptSummary | null {
  const category = toRef(prompt.subject as Rel<Subject>)
  const style = toRef(prompt.artStyle as Rel<ArtStyle>)
  const contentTypeDoc = populated<ContentType>(prompt.contentType as Rel<ContentType>)
  const contentType = toRef(contentTypeDoc)
  if (!prompt.slug || !prompt.publishedAt || !category || !style || !contentTypeDoc || !contentType) return null

  const tools = (prompt.tools ?? []).flatMap((entry) => {
    const tool = toRef(entry.tool as Rel<Tool>)
    return tool ? [{ ...tool, fit: entry.fit }] : []
  })

  return {
    id: prompt.id,
    title: prompt.title,
    blurb: prompt.blurb ?? '',
    category,
    style,
    tools,
    contentType: { ...contentType, usesSteps: Boolean(contentTypeDoc.usesSteps) },
    contentRating: prompt.contentRating,
    referenceRequired: Boolean(prompt.referenceRequired),
    cover: toImage(prompt.coverImage as Rel<Media>, prompt.title),
    publishedAt: new Date(prompt.publishedAt).toISOString(),
    webUrl: `${SITE_URL}/${category.slug}/${style.slug}/${prompt.slug}/`,
  }
}

export function toDetail(prompt: Prompt): PromptDetail | null {
  const summary = toSummary(prompt)
  if (!summary) return null
  const usesSteps = Boolean(prompt.contentTypeUsesSteps)

  return {
    ...summary,
    referenceNote: prompt.referenceRequired ? prompt.referenceNote || null : null,
    promptText: usesSteps ? null : prompt.promptText || null,
    steps: usesSteps
      ? (prompt.steps ?? []).map((step) => ({
          label: step.label,
          note: step.note,
          promptText: step.promptText,
          image: toImage(step.exampleResult as Rel<Media>, `${prompt.title}: ${step.label}`),
        }))
      : [],
    examples: usesSteps
      ? []
      : (prompt.exampleResults ?? []).flatMap((entry) => {
          const result = toImage(entry.image as Rel<Media>, prompt.title)
          return result ? [{ image: result, note: entry.note || null }] : []
        }),
    quickAnswer: prompt.quickAnswer || null,
    faqs: (prompt.faqs ?? []).map((faq) => ({ question: faq.question, answer: faq.answer })),
  }
}
