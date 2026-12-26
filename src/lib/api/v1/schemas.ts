// The /api/v1 contract. These schemas are the single source of truth: response
// types, /api/v1/openapi.json and the contract test are all derived from them.
//
// v1 RULE: only ever ADD optional or new fields. Never remove, rename or retype
// one -- installed apps keep calling v1 for years. A breaking change goes in v2.
import { z } from 'zod'

const id = z.number().int()
const nullableString = z.string().nullable()
const nullableInt = z.number().int().nullable()

export const imageVariant = z.object({
  url: z.string(),
  width: nullableInt,
  height: nullableInt,
})

export const image = z.object({
  url: z.string(),
  width: nullableInt,
  height: nullableInt,
  alt: z.string(),
  thumbnail: imageVariant.nullable(),
  card: imageVariant.nullable(),
})

export const ref = z.object({ id, slug: z.string(), name: z.string() })
export const contentTypeRef = ref.extend({ usesSteps: z.boolean() })
export const toolRef = ref.extend({ fit: z.enum(['great', 'good']) })
export const contentRating = z.enum(['general', 'teen', 'mature'])

export const tool = ref.extend({
  vendor: nullableString,
  supportsReferenceImage: z.boolean(),
  sortOrder: z.number(),
  promptCount: z.number().int(),
})

export const taxonomy = ref.extend({
  colorHex: nullableString,
  sortOrder: z.number(),
  promptCount: z.number().int(),
})

export const promptSummary = z.object({
  id,
  title: z.string(),
  blurb: z.string(),
  category: ref,
  style: ref,
  tools: z.array(toolRef),
  contentType: contentTypeRef,
  contentRating,
  referenceRequired: z.boolean(),
  cover: image.nullable(),
  referenceImage: image.nullable(),
  publishedAt: z.string(),
  webUrl: z.string(),
})

export const promptDetail = promptSummary.extend({
  referenceNote: nullableString,
  promptText: nullableString,
  steps: z.array(z.object({ label: z.string(), note: z.string(), promptText: z.string(), image: image.nullable() })),
  examples: z.array(z.object({ image, note: nullableString })),
  quickAnswer: nullableString,
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })),
})

export const metaResponse = z.object({
  data: z.object({
    apiVersion: z.string(),
    minAppVersion: z.string(),
    maintenance: z.boolean(),
    counts: z.object({
      prompts: z.number().int(),
      tools: z.number().int(),
      styles: z.number().int(),
      categories: z.number().int(),
    }),
    contentTypes: z.array(contentTypeRef),
  }),
})

export const toolsResponse = z.object({ data: z.array(tool) })
export const stylesResponse = z.object({ data: z.array(taxonomy) })
export const categoriesResponse = z.object({ data: z.array(taxonomy) })
export const promptsResponse = z.object({ data: z.array(promptSummary), nextCursor: nullableString })
export const promptResponse = z.object({ data: promptDetail })
export const errorResponse = z.object({ error: z.object({ code: z.string(), message: z.string() }) })

export type Image = z.infer<typeof image>
export type Ref = z.infer<typeof ref>
export type ToolDto = z.infer<typeof tool>
export type TaxonomyDto = z.infer<typeof taxonomy>
export type PromptSummary = z.infer<typeof promptSummary>
export type PromptDetail = z.infer<typeof promptDetail>
export type MetaResponse = z.infer<typeof metaResponse>
