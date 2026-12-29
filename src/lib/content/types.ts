/** What the public pages and the API work with. Built from the database in ./prompts and ../queries. */

export type ImageVariant = { url: string; width: number | null; height: number | null }

export type MediaRecord = {
  id: number
  filename: string
  alt: string
  url: string
  width: number | null
  height: number | null
  /** 400px and 800px copies; null when none was made. */
  thumbnail: ImageVariant | null
  card: ImageVariant | null
}

export type TaxonomyRecord = {
  id: number
  name: string
  slug: string
  colorHex: string | null
  sortOrder: number | null
  updatedAt: string
}

export type CategoryRecord = TaxonomyRecord & { description: string | null }

export type StyleRecord = TaxonomyRecord

export type ToolRecord = {
  id: number
  name: string
  slug: string
  vendor: string | null
  sortOrder: number | null
  supportsReferenceImage: boolean
  active: boolean
  updatedAt: string
}

export type ContentTypeRecord = { id: number; name: string; slug: string; usesSteps: boolean }

export type PromptStep = { label: string; note: string; promptText: string; image: MediaRecord | null }

export type ContentRating = 'general' | 'teen' | 'mature'

/** A published prompt. The database guarantees its slug, category, style, type and publish date. */
export type PromptRecord = {
  id: number
  title: string
  slug: string
  blurb: string
  category: CategoryRecord
  style: StyleRecord
  contentType: ContentTypeRecord
  usesSteps: boolean
  tools: (ToolRecord & { fit: 'great' | 'good' })[]
  cover: MediaRecord | null
  referenceRequired: boolean
  referenceNote: string | null
  referenceImage: MediaRecord | null
  promptText: string | null
  steps: PromptStep[]
  examples: { image: MediaRecord | null; note: string | null }[]
  faqs: { question: string; answer: string }[]
  relatedIds: number[]
  quickAnswer: string | null
  articleHeading: string | null
  articleHtml: string | null
  seoTitle: string | null
  seoDescription: string | null
  contentRating: ContentRating
  publishedAt: string
  verifiedByName: string | null
  lastVerified: string | null
  createdAt: string
  updatedAt: string
}

export type AdSettings = {
  enabled: boolean
  leaderboardCode: string | null
  inContentCode: string | null
  sidebarCode: string | null
}

export type SiteSettings = { logo: MediaRecord | null; favicon: MediaRecord | null }
