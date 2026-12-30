/** Subjects, art styles, tools and content types: the four lists prompts are filed under. */
import { and, asc, count, desc, eq, ne } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { categories, contentTypes, prompts, promptTools, styles, tools } from '@/db/schema'
import { freeSlug, RESERVED_SLUGS, slugify } from '@/lib/slug'
import { AdminError } from './errors'

const KINDS = {
  subjects: { table: categories, noun: 'subject' },
  'art-styles': { table: styles, noun: 'art style' },
  tools: { table: tools, noun: 'tool' },
  'content-types': { table: contentTypes, noun: 'content type' },
} as const

export type TaxonomyKind = keyof typeof KINDS

export const isKind = (value: unknown): value is TaxonomyKind => typeof value === 'string' && Object.hasOwn(KINDS, value)

export type TaxonomyValues = {
  name: string
  sortOrder?: number
  description?: string
  colorHex?: string
  iconMediaId?: number | null
  helps?: string[]
  hurts?: string[]
  vendor?: string
  supportsReferenceImage?: boolean
  supportsChains?: boolean
  active?: boolean
  usesSteps?: boolean
}

export type TaxonomyRecord = Required<TaxonomyValues> & { id: number; slug: string; slugLocked: boolean }

/** How many prompts are filed under this entry, optionally only live ones. */
async function uses(kind: TaxonomyKind, id: number, liveOnly: boolean): Promise<number> {
  const live = liveOnly ? eq(prompts.status, 'published') : undefined
  if (kind === 'tools') {
    const [row] = await getDb()
      .select({ total: count() })
      .from(promptTools)
      .innerJoin(prompts, eq(prompts.id, promptTools.promptId))
      .where(and(eq(promptTools.toolId, id), live))
    return row.total
  }
  const column = kind === 'subjects' ? prompts.categoryId : kind === 'art-styles' ? prompts.styleId : prompts.contentTypeId
  const [row] = await getDb().select({ total: count() }).from(prompts).where(and(eq(column, id), live))
  return row.total
}

export async function list(kind: TaxonomyKind): Promise<{ id: number; name: string; slug: string; sortOrder: number; promptCount: number }[]> {
  const table = KINDS[kind].table as typeof tools
  const rows = await getDb().select().from(table).orderBy(asc(table.sortOrder), desc(table.createdAt))
  return Promise.all(
    rows.map(async (row) => ({ id: row.id, name: row.name, slug: row.slug, sortOrder: row.sortOrder ?? 0, promptCount: await uses(kind, row.id, false) })),
  )
}

export async function get(kind: TaxonomyKind, id: number): Promise<TaxonomyRecord | null> {
  const table = KINDS[kind].table as typeof tools
  const [found] = await getDb().select().from(table).where(eq(table.id, id))
  if (!found) return null
  const row = found as unknown as Partial<typeof categories.$inferSelect & typeof styles.$inferSelect & typeof tools.$inferSelect & typeof contentTypes.$inferSelect>
  return {
    id,
    name: found.name,
    slug: found.slug,
    slugLocked: (await uses(kind, id, true)) > 0,
    sortOrder: found.sortOrder ?? 0,
    description: row.description ?? '',
    colorHex: row.colorHex ?? '',
    iconMediaId: row.iconMediaId ?? null,
    helps: row.wordGuide?.helps ?? [],
    hurts: row.wordGuide?.hurts ?? [],
    vendor: row.vendor ?? '',
    supportsReferenceImage: row.supportsReferenceImage ?? true,
    supportsChains: row.supportsChains ?? false,
    active: row.active ?? true,
    usesSteps: row.usesSteps ?? false,
  }
}

const words = (values: string[] | undefined) => (values ?? []).map((word) => word.trim()).filter(Boolean)

/** The columns each list has beyond name, slug and order. */
function extras(kind: TaxonomyKind, values: TaxonomyValues) {
  if (kind === 'subjects') {
    return { description: values.description?.trim() || null, colorHex: values.colorHex?.trim() || null, iconMediaId: values.iconMediaId ?? null }
  }
  if (kind === 'art-styles') {
    return { colorHex: values.colorHex?.trim() || null, wordGuide: { helps: words(values.helps), hurts: words(values.hurts) } }
  }
  if (kind === 'tools') {
    return {
      vendor: values.vendor?.trim() || null,
      supportsReferenceImage: values.supportsReferenceImage ?? true,
      supportsChains: values.supportsChains ?? false,
      active: values.active ?? true,
    }
  }
  return { usesSteps: values.usesSteps ?? false }
}

export async function save(kind: TaxonomyKind, id: number | null, values: TaxonomyValues): Promise<number> {
  const db = getDb()
  const { noun } = KINDS[kind]
  const table = KINDS[kind].table as typeof tools
  const name = values.name.trim()
  if (!name) throw new AdminError('Name is required.')
  const [existing] = id ? await db.select().from(table).where(eq(table.id, id)) : []
  if (id && !existing) throw new AdminError(`This ${noun} no longer exists.`)

  const [sameName] = await db.select({ id: table.id }).from(table).where(id ? and(eq(table.name, name), ne(table.id, id)) : eq(table.name, name))
  if (sameName) throw new AdminError(`There is already a ${noun} called “${name}”.`)

  // A published page lives at this address, so it stays.
  const slug =
    existing && (await uses(kind, existing.id, true)) > 0
      ? existing.slug
      : await freeSlug(slugify(name) || noun.replace(' ', '-'), async (candidate) => {
          // Category pages sit at the root of the site, beside its own pages.
          if (kind === 'subjects' && RESERVED_SLUGS.has(candidate)) return true
          const same = eq(table.slug, candidate)
          const [row] = await db.select({ id: table.id }).from(table).where(id ? and(same, ne(table.id, id)) : same).limit(1)
          return Boolean(row)
        })

  const data = { name, slug, sortOrder: values.sortOrder ?? 0, updatedAt: new Date(), ...extras(kind, values) }
  if (existing) {
    await db.update(table).set(data).where(eq(table.id, existing.id))
    return existing.id
  }
  const [row] = await db.insert(table).values(data).returning({ id: table.id })
  return row.id
}

export async function remove(kind: TaxonomyKind, id: number): Promise<void> {
  const table = KINDS[kind].table as typeof tools
  const total = await uses(kind, id, false)
  if (total > 0) {
    throw new AdminError(`This ${KINDS[kind].noun} is used by ${total} prompt${total === 1 ? '' : 's'}, so it can’t be deleted.`)
  }
  await getDb().delete(table).where(eq(table.id, id))
}
