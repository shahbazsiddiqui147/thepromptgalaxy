/**
 * The custom CMS's tables. They live in the Postgres schema `cms`, beside
 * Payload's tables in `public`, so the two can never collide and rolling back
 * is a redeploy. After changing this file run `pnpm cms:generate` and commit
 * the new SQL in ./migrations.
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

export const cms = pgSchema('cms')

export const promptStatus = cms.enum('prompt_status', ['draft', 'published'])
export const toolFit = cms.enum('tool_fit', ['great', 'good'])
export const contentRating = cms.enum('content_rating', ['general', 'teen', 'mature'])
export const messageState = cms.enum('message_state', ['new', 'read', 'spam'])
export const submissionState = cms.enum('submission_state', ['pending', 'approved', 'rejected'])

export type WordGuide = { helps: string[]; hurts: string[] }

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

// Millisecond precision, as Payload stored them, so existing API cursors stay valid.
const moment = (name: string) => timestamp(name, { precision: 3, withTimezone: true })
const createdAt = () => moment('created_at').notNull().defaultNow()
const updatedAt = () => moment('updated_at').notNull().defaultNow()

export const media = cms.table('media', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull().unique(),
  alt: text('alt').notNull(),
  mimeType: text('mime_type'),
  filesize: integer('filesize'),
  width: integer('width'),
  height: integer('height'),
  thumbFilename: text('thumb_filename'),
  thumbFilesize: integer('thumb_filesize'),
  thumbWidth: integer('thumb_width'),
  thumbHeight: integer('thumb_height'),
  cardFilename: text('card_filename'),
  cardFilesize: integer('card_filesize'),
  cardWidth: integer('card_width'),
  cardHeight: integer('card_height'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const categories = cms.table('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  colorHex: text('color_hex'),
  sortOrder: doublePrecision('sort_order'),
  iconMediaId: integer('icon_media_id').references(() => media.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const styles = cms.table('styles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  colorHex: text('color_hex'),
  sortOrder: doublePrecision('sort_order'),
  wordGuide: jsonb('word_guide').$type<WordGuide>().notNull().default({ helps: [], hurts: [] }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const tools = cms.table('tools', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  vendor: text('vendor'),
  sortOrder: doublePrecision('sort_order'),
  supportsReferenceImage: boolean('supports_reference_image').notNull().default(true),
  supportsChains: boolean('supports_chains').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const contentTypes = cms.table('content_types', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  usesSteps: boolean('uses_steps').notNull().default(false),
  sortOrder: doublePrecision('sort_order'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const users = cms.table(
  'users',
  {
    id: serial('id').primaryKey(),
    name: text('name'),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    lockedUntil: moment('locked_until'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('users_email_lower').on(sql`lower(${t.email})`)],
)

export const userSessions = cms.table('user_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: moment('expires_at').notNull(),
  createdAt: createdAt(),
})

export const prompts = cms.table(
  'prompts',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull().default(''),
    slug: text('slug').unique(),
    blurb: text('blurb'),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'restrict' }),
    styleId: integer('style_id').references(() => styles.id, { onDelete: 'restrict' }),
    contentTypeId: integer('content_type_id').references(() => contentTypes.id, { onDelete: 'restrict' }),
    coverMediaId: integer('cover_media_id').references(() => media.id, { onDelete: 'restrict' }),
    referenceRequired: boolean('reference_required').notNull().default(false),
    referenceNote: text('reference_note'),
    referenceMediaId: integer('reference_media_id').references(() => media.id, { onDelete: 'restrict' }),
    promptText: text('prompt_text'),
    quickAnswer: text('quick_answer'),
    articleHeading: text('article_heading'),
    articleHtml: text('article_html'),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    contentRating: contentRating('content_rating').notNull().default('general'),
    status: promptStatus('status').notNull().default('draft'),
    publishedAt: moment('published_at'),
    verifiedBy: integer('verified_by').references(() => users.id, { onDelete: 'set null' }),
    lastVerified: moment('last_verified'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('prompts_newest').on(t.status, t.publishedAt.desc(), t.id.desc()),
    index('prompts_category').on(t.categoryId),
    index('prompts_style').on(t.styleId),
    check(
      'prompts_published_complete',
      sql`${t.status} <> 'published' OR (${t.slug} IS NOT NULL AND ${t.publishedAt} IS NOT NULL AND ${t.categoryId} IS NOT NULL AND ${t.styleId} IS NOT NULL AND ${t.contentTypeId} IS NOT NULL)`,
    ),
  ],
)

const promptId = () => integer('prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' })
const position = () => integer('position').notNull()

export const promptTools = cms.table(
  'prompt_tools',
  {
    promptId: promptId(),
    position: position(),
    toolId: integer('tool_id').notNull().references(() => tools.id, { onDelete: 'restrict' }),
    fit: toolFit('fit').notNull().default('good'),
  },
  (t) => [primaryKey({ columns: [t.promptId, t.position] }), index('prompt_tools_tool').on(t.toolId)],
)

export const promptSteps = cms.table(
  'prompt_steps',
  {
    promptId: promptId(),
    position: position(),
    label: text('label'),
    note: text('note'),
    promptText: text('prompt_text'),
    exampleMediaId: integer('example_media_id').references(() => media.id, { onDelete: 'restrict' }),
  },
  (t) => [primaryKey({ columns: [t.promptId, t.position] })],
)

export const promptExamples = cms.table(
  'prompt_examples',
  {
    promptId: promptId(),
    position: position(),
    mediaId: integer('media_id').references(() => media.id, { onDelete: 'restrict' }),
    note: text('note'),
  },
  (t) => [primaryKey({ columns: [t.promptId, t.position] })],
)

export const promptFaqs = cms.table(
  'prompt_faqs',
  {
    promptId: promptId(),
    position: position(),
    question: text('question'),
    answer: text('answer'),
  },
  (t) => [primaryKey({ columns: [t.promptId, t.position] })],
)

export const promptRelated = cms.table(
  'prompt_related',
  {
    promptId: promptId(),
    position: position(),
    relatedPromptId: integer('related_prompt_id').notNull().references(() => prompts.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.promptId, t.position] })],
)

export const customers = cms.table(
  'customers',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    lockedUntil: moment('locked_until'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('customers_email_lower').on(sql`lower(${t.email})`)],
)

const customerId = () => integer('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' })

export const customerSessions = cms.table('customer_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  customerId: customerId(),
  expiresAt: moment('expires_at').notNull(),
  createdAt: createdAt(),
})

export const savedPrompts = cms.table(
  'saved_prompts',
  {
    customerId: customerId(),
    promptId: promptId(),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.customerId, t.promptId] }), index('saved_prompts_prompt').on(t.promptId)],
)

// One row each: the id is pinned to 1.
export const siteSettings = cms.table(
  'site_settings',
  {
    id: integer('id').primaryKey().default(1),
    logoMediaId: integer('logo_media_id').references(() => media.id, { onDelete: 'set null' }),
    faviconMediaId: integer('favicon_media_id').references(() => media.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [check('site_settings_single_row', sql`${t.id} = 1`)],
)

export const adSettings = cms.table(
  'ad_settings',
  {
    id: integer('id').primaryKey().default(1),
    enabled: boolean('enabled').notNull().default(false),
    leaderboardCode: text('leaderboard_code'),
    inContentCode: text('in_content_code'),
    sidebarCode: text('sidebar_code'),
    updatedAt: updatedAt(),
  },
  (t) => [check('ad_settings_single_row', sql`${t.id} = 1`)],
)

// Guides: long-form articles at /guides/. A guide's body is an ordered list of blocks, so the
// images and prompts it shows are real references that cannot be deleted from under it.
export const blockKind = cms.enum('guide_block_kind', ['text', 'image', 'prompt', 'table'])

export const authors = cms.table('authors', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  bio: text('bio'),
  avatarMediaId: integer('avatar_media_id').references(() => media.id, { onDelete: 'restrict' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const guides = cms.table(
  'guides',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull().default(''),
    slug: text('slug').unique(),
    summary: text('summary'),
    coverMediaId: integer('cover_media_id').references(() => media.id, { onDelete: 'restrict' }),
    authorId: integer('author_id').references(() => authors.id, { onDelete: 'restrict' }),
    /** The day the advice was last tried, as YYYY-MM-DD. */
    testedOn: text('tested_on'),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    status: promptStatus('status').notNull().default('draft'),
    publishedAt: moment('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('guides_newest').on(t.status, t.publishedAt.desc(), t.id.desc()),
    check(
      'guides_published_complete',
      sql`${t.status} <> 'published' OR (${t.slug} IS NOT NULL AND ${t.publishedAt} IS NOT NULL AND ${t.authorId} IS NOT NULL AND ${t.coverMediaId} IS NOT NULL)`,
    ),
  ],
)

const guideId = () => integer('guide_id').notNull().references(() => guides.id, { onDelete: 'cascade' })

export const guideBlocks = cms.table(
  'guide_blocks',
  {
    guideId: guideId(),
    position: position(),
    kind: blockKind('kind').notNull(),
    /** Sanitised HTML of a text block, or the typed rows of a table block. */
    body: text('body'),
    mediaId: integer('media_id').references(() => media.id, { onDelete: 'restrict' }),
    media2Id: integer('media2_id').references(() => media.id, { onDelete: 'restrict' }),
    caption: text('caption'),
    caption2: text('caption2'),
    promptId: integer('prompt_id').references(() => prompts.id, { onDelete: 'restrict' }),
  },
  (t) => [primaryKey({ columns: [t.guideId, t.position] }), index('guide_blocks_prompt').on(t.promptId)],
)

export const guideFaqs = cms.table(
  'guide_faqs',
  {
    guideId: guideId(),
    position: position(),
    question: text('question'),
    answer: text('answer'),
  },
  (t) => [primaryKey({ columns: [t.guideId, t.position] })],
)

export const guideRelated = cms.table(
  'guide_related',
  {
    guideId: guideId(),
    position: position(),
    relatedGuideId: integer('related_guide_id').notNull().references(() => guides.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.guideId, t.position] })],
)

export const contactMessages = cms.table(
  'contact_messages',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    reason: text('reason'),
    message: text('message').notNull(),
    state: messageState('state').notNull().default('new'),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
  },
  // The first index serves the per-IP rate limit, the second the inbox.
  (t) => [index('contact_messages_ip').on(t.ipHash, t.createdAt), index('contact_messages_inbox').on(t.state, t.createdAt)],
)

export const promptSubmissions = cms.table(
  'prompt_submissions',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    promptText: text('prompt_text').notNull(),
    isChain: boolean('is_chain').notNull().default(false),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    toolId: integer('tool_id').references(() => tools.id, { onDelete: 'set null' }),
    styleId: integer('style_id').references(() => styles.id, { onDelete: 'set null' }),
    email: text('email'),
    state: submissionState('state').notNull().default('pending'),
    /** The draft made when the submission was approved. */
    promptId: integer('prompt_id').references(() => prompts.id, { onDelete: 'set null' }),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
  },
  (t) => [
    index('prompt_submissions_ip').on(t.ipHash, t.createdAt),
    index('prompt_submissions_inbox').on(t.state, t.createdAt),
  ],
)

/** Images wait here, not in R2, until an admin approves the submission. */
export const submissionImages = cms.table(
  'submission_images',
  {
    id: serial('id').primaryKey(),
    submissionId: integer('submission_id').notNull().references(() => promptSubmissions.id, { onDelete: 'cascade' }),
    data: bytea('data').notNull(),
    mimeType: text('mime_type').notNull(),
    width: integer('width'),
    height: integer('height'),
    createdAt: createdAt(),
  },
  (t) => [
    index('submission_images_submission').on(t.submissionId),
    check('submission_images_size', sql`octet_length(${t.data}) <= 5242880`),
    check('submission_images_mime', sql`${t.mimeType} IN ('image/jpeg', 'image/png', 'image/webp')`),
  ],
)
