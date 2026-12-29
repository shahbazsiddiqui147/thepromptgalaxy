// Content records -> v1 response shapes. Pure functions, no database access.
// Only fields listed here ever leave the server.
import type { MediaRecord, PromptRecord } from '@/lib/content/types'
import { SITE_URL } from '@/lib/siteIndex'
import type { Image, PromptDetail, PromptSummary, Ref } from './schemas'

export function toImage(media: MediaRecord | null, fallbackAlt: string): Image | null {
  if (!media) return null
  return {
    url: media.url,
    width: media.width,
    height: media.height,
    alt: media.alt || fallbackAlt,
    thumbnail: media.thumbnail,
    card: media.card,
  }
}

const toRef = ({ id, slug, name }: Ref): Ref => ({ id, slug, name })

export function toSummary(prompt: PromptRecord): PromptSummary {
  return {
    id: prompt.id,
    title: prompt.title,
    blurb: prompt.blurb,
    category: toRef(prompt.category),
    style: toRef(prompt.style),
    tools: prompt.tools.map((tool) => ({ ...toRef(tool), fit: tool.fit })),
    contentType: { ...toRef(prompt.contentType), usesSteps: prompt.usesSteps },
    contentRating: prompt.contentRating,
    referenceRequired: prompt.referenceRequired,
    cover: toImage(prompt.cover, prompt.title),
    referenceImage: toImage(prompt.referenceImage, `${prompt.title}: original reference photo`),
    publishedAt: prompt.publishedAt,
    webUrl: `${SITE_URL}/${prompt.category.slug}/${prompt.style.slug}/${prompt.slug}/`,
  }
}

export function toDetail(prompt: PromptRecord): PromptDetail {
  return {
    ...toSummary(prompt),
    referenceNote: prompt.referenceRequired ? prompt.referenceNote || null : null,
    promptText: prompt.usesSteps ? null : prompt.promptText || null,
    steps: prompt.usesSteps
      ? prompt.steps.map((step) => ({
          label: step.label,
          note: step.note,
          promptText: step.promptText,
          image: toImage(step.image, `${prompt.title}: ${step.label}`),
        }))
      : [],
    examples: prompt.usesSteps
      ? []
      : prompt.examples.flatMap((entry) => {
          const result = toImage(entry.image, prompt.title)
          return result ? [{ image: result, note: entry.note || null }] : []
        }),
    quickAnswer: prompt.quickAnswer || null,
    faqs: prompt.faqs.map((faq) => ({ question: faq.question, answer: faq.answer })),
  }
}
