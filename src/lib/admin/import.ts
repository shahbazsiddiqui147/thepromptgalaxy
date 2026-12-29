/**
 * Bulk import of prompts from a manifest (the Batch 1 format) and image files.
 * Preview first; every prompt arrives as a draft; nothing existing is changed,
 * except that a never-published draft without images receives them.
 *
 * Files are matched by name:
 *   <slug>.png|jpg|jpeg|webp        example result (and card image)
 *   <slug>-cover.<ext>              card crop, used as the card image instead
 *   <face>.<ext>                    reference face named by `referenceImage`
 */
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { categories, contentTypes, media, prompts, promptExamples, styles, tools } from '@/db/schema'
import { uploadImage } from '@/lib/media/library'
import { slugify } from '@/lib/slug'
import { AdminError } from './errors'
import { emptyInput, loadPrompt, savePrompt } from './prompts'
import * as taxonomy from './taxonomy'

export const FACE_ALT = 'AI-generated sample face (fictional person)'
const IMAGE = /\.(png|jpe?g|webp)$/i

type Term = { name: string; slug?: string; description?: string; colorHex?: string; sortOrder?: number; wordChoiceGuide?: { helps?: { word: string }[]; hurts?: { word: string }[] } }
type Entry = {
  title: string
  slug: string
  category: string
  style: string
  blurb: string
  referenceNote?: string
  referenceImage?: string
  promptText?: string
  quickAnswer?: string
  faqs?: { question: string; answer: string }[]
  metaTitle?: string
  metaDescription?: string
}
type Manifest = {
  defaults: { tool: string; toolFit?: string; contentType: string; contentRating?: string }
  subjects: Term[]
  artStyles: Term[]
  prompts: Entry[]
}

export type PlanItem = {
  slug: string
  title: string
  action: 'create' | 'attach' | 'skip'
  image: string | null
  cover: string | null
  reference: { name: string; file: string | null } | null
}

export type ImportPlan = {
  errors: string[]
  newSubjects: string[]
  newStyles: string[]
  items: PlanItem[]
  unmatched: string[]
  withoutImage: string[]
}

function parseManifest(json: string): Manifest {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new AdminError('The manifest is not valid JSON.')
  }
  const found = data as Partial<Manifest> | null
  if (!found || typeof found !== 'object' || !Array.isArray(found.prompts) || !found.defaults?.tool || !found.defaults.contentType) {
    throw new AdminError('The manifest needs “defaults” (with tool and contentType) and a “prompts” list.')
  }
  if (found.prompts.some((entry) => !entry || typeof entry.title !== 'string' || typeof entry.slug !== 'string')) {
    throw new AdminError('Every prompt in the manifest needs a title and a slug.')
  }
  return { defaults: found.defaults, subjects: found.subjects ?? [], artStyles: found.artStyles ?? [], prompts: found.prompts }
}

const stem = (name: string) => name.replace(/\.[^.]+$/, '').toLowerCase()
const faceName = (value: string) => stem(value.trim()).replace(/^sample-face-/, '')
const faceFiles = (face: string) => [`sample-face-${face}.webp`, `${face}.webp`]

/** The database side of a manifest: ids for what exists, and what is wrong. */
async function inspect(manifest: Manifest) {
  const db = getDb()
  const [subjectRows, styleRows, [tool], [contentType]] = await Promise.all([
    db.select({ id: categories.id, name: categories.name }).from(categories),
    db.select({ id: styles.id, name: styles.name }).from(styles),
    db.select({ id: tools.id }).from(tools).where(eq(tools.slug, manifest.defaults.tool)),
    db.select({ id: contentTypes.id }).from(contentTypes).where(eq(contentTypes.slug, manifest.defaults.contentType)),
  ])
  return {
    subjects: new Map(subjectRows.map((row) => [row.name, row.id])),
    styles: new Map(styleRows.map((row) => [row.name, row.id])),
    toolId: tool?.id,
    contentTypeId: contentType?.id,
  }
}

async function faceId(face: string): Promise<number | null> {
  const [row] = await getDb().select({ id: media.id }).from(media).where(inArray(media.filename, faceFiles(face)))
  return row?.id ?? null
}

/** What importing each prompt would do: an existing one is skipped, or completed with its images. */
async function existingAction(slug: string, hasImage: boolean): Promise<{ action: PlanItem['action']; id: number | null }> {
  const db = getDb()
  const [row] = await db.select().from(prompts).where(eq(prompts.slug, slug))
  if (!row) return { action: 'create', id: null }
  const [example] = await db.select({ position: promptExamples.position }).from(promptExamples).where(eq(promptExamples.promptId, row.id)).limit(1)
  const bare = row.status === 'draft' && !row.publishedAt && !row.coverMediaId && !example
  return { action: bare && hasImage ? 'attach' : 'skip', id: row.id }
}

export async function planImport(json: string, fileNames: string[], { onlyWithImages }: { onlyWithImages: boolean }): Promise<ImportPlan> {
  const empty: ImportPlan = { errors: [], newSubjects: [], newStyles: [], items: [], unmatched: [], withoutImage: [] }
  let manifest: Manifest
  try {
    manifest = parseManifest(json)
  } catch (error) {
    return { ...empty, errors: [(error as Error).message] }
  }
  const have = await inspect(manifest)
  const errors: string[] = []
  if (!have.toolId) errors.push(`There is no tool with the slug “${manifest.defaults.tool}”.`)
  if (!have.contentTypeId) errors.push(`There is no content type with the slug “${manifest.defaults.contentType}”.`)

  const files = new Map<string, string>()
  for (const name of fileNames) {
    if (!IMAGE.test(name)) continue
    const key = stem(name)
    if (files.has(key)) errors.push(`Two files for “${key}”: ${files.get(key)} and ${name}.`)
    files.set(key, name)
  }

  const declared = { subjects: new Set(manifest.subjects.map((term) => term.name)), styles: new Set(manifest.artStyles.map((term) => term.name)) }
  const used = new Set<string>()
  const seen = new Set<string>()
  const faces = new Map<string, boolean>()
  const items: PlanItem[] = []

  for (const entry of manifest.prompts) {
    const about = `“${entry.slug}”`
    if (seen.has(entry.slug)) errors.push(`The slug ${about} is in the manifest twice.`)
    seen.add(entry.slug)
    const expected = slugify(entry.title)
    if (entry.slug !== expected) errors.push(`The slug ${about} does not match its title, which gives “${expected}”.`)
    if (!entry.blurb?.trim()) errors.push(`${about} has no blurb.`)
    if (!have.subjects.has(entry.category) && !declared.subjects.has(entry.category)) errors.push(`${about}: there is no subject called “${entry.category}”.`)
    if (!have.styles.has(entry.style) && !declared.styles.has(entry.style)) errors.push(`${about}: there is no art style called “${entry.style}”.`)

    const image = files.get(entry.slug) ?? null
    const cover = files.get(`${entry.slug}-cover`) ?? null
    let reference: PlanItem['reference'] = null
    if (entry.referenceImage) {
      const face = faceName(entry.referenceImage)
      const file = files.get(face) ?? files.get(`sample-face-${face}`) ?? null
      if (!faces.has(face)) faces.set(face, (await faceId(face)) !== null)
      if (!faces.get(face) && !file) errors.push(`${about}: the reference face “${face}” is not in the media library or among the files.`)
      reference = { name: face, file }
    }
    for (const name of [image, cover, reference?.file]) if (name) used.add(name)
    if (onlyWithImages && !image) continue
    const { action } = await existingAction(entry.slug, Boolean(image))
    items.push({ slug: entry.slug, title: entry.title, action, image, cover, reference })
  }

  const creating = items.filter((item) => item.action === 'create').map((item) => manifest.prompts.find((entry) => entry.slug === item.slug)!)
  return {
    errors,
    newSubjects: [...new Set(creating.map((entry) => entry.category))].filter((name) => declared.subjects.has(name) && !have.subjects.has(name)),
    newStyles: [...new Set(creating.map((entry) => entry.style))].filter((name) => declared.styles.has(name) && !have.styles.has(name)),
    items,
    unmatched: fileNames.filter((name) => !used.has(name)),
    withoutImage: manifest.prompts.filter((entry) => !files.has(entry.slug)).map((entry) => entry.slug),
  }
}

async function ensureTerm(kind: 'subjects' | 'art-styles', known: Map<string, number>, name: string, declared: Term[]): Promise<number> {
  const found = known.get(name)
  if (found) return found
  const term = declared.find((item) => item.name === name)!
  return taxonomy.save(kind, null, {
    name,
    description: term.description,
    colorHex: term.colorHex,
    sortOrder: term.sortOrder,
    helps: term.wordChoiceGuide?.helps?.map((item) => item.word),
    hurts: term.wordChoiceGuide?.hurts?.map((item) => item.word),
  })
}

/** Uploads under the given name, or reuses what an earlier, interrupted run stored there. */
async function storedImage(baseName: string, data: Buffer, alt: string): Promise<number> {
  const [row] = await getDb().select({ id: media.id }).from(media).where(eq(media.filename, `${baseName}.webp`))
  return row?.id ?? (await uploadImage(data, `${baseName}.png`, alt)).id
}

export async function importPrompt(
  json: string,
  slug: string,
  files: { name: string; data: Buffer }[],
): Promise<{ slug: string; action: 'created' | 'attached' | 'skipped' }> {
  const manifest = parseManifest(json)
  const entry = manifest.prompts.find((item) => item.slug === slug)
  if (!entry) throw new AdminError(`“${slug}” is not in the manifest.`)
  const one = JSON.stringify({ ...manifest, prompts: [entry] })
  const plan = await planImport(one, files.map((file) => file.name), { onlyWithImages: false })
  if (plan.errors.length) throw new AdminError(plan.errors.join(' '))
  const item = plan.items[0]
  if (item.action === 'skip') return { slug, action: 'skipped' }

  const have = await inspect(manifest)
  const data = (name: string) => files.find((file) => file.name === name)!.data
  const exampleId = item.image ? await storedImage(slug, data(item.image), `${entry.title}: example result`) : null
  const coverId = item.cover ? await storedImage(`${slug}-cover`, data(item.cover), `${entry.title}: card image`) : exampleId
  const referenceId = item.reference
    ? ((await faceId(item.reference.name)) ?? (await storedImage(`sample-face-${item.reference.name}`, data(item.reference.file!), FACE_ALT)))
    : null
  const images = {
    coverMediaId: coverId,
    examples: exampleId ? [{ mediaId: exampleId, note: '' }] : [],
  }

  if (item.action === 'attach') {
    const [row] = await getDb().select({ id: prompts.id }).from(prompts).where(eq(prompts.slug, slug))
    const current = (await loadPrompt(row.id))!.input
    await savePrompt(row.id, { ...current, ...images, referenceMediaId: current.referenceMediaId ?? referenceId }, 'draft')
    return { slug, action: 'attached' }
  }

  const rating = manifest.defaults.contentRating
  const saved = await savePrompt(
    null,
    {
      ...emptyInput(),
      ...images,
      title: entry.title,
      blurb: entry.blurb,
      categoryId: await ensureTerm('subjects', have.subjects, entry.category, manifest.subjects),
      styleId: await ensureTerm('art-styles', have.styles, entry.style, manifest.artStyles),
      contentTypeId: have.contentTypeId!,
      contentRating: rating === 'teen' || rating === 'mature' ? rating : 'general',
      tools: [{ toolId: have.toolId!, fit: manifest.defaults.toolFit === 'great' ? 'great' : 'good' }],
      referenceRequired: Boolean(entry.referenceNote || entry.referenceImage),
      referenceNote: entry.referenceNote ?? '',
      referenceMediaId: referenceId,
      promptText: entry.promptText ?? '',
      quickAnswer: entry.quickAnswer ?? '',
      faqs: entry.faqs ?? [],
      seoTitle: entry.metaTitle ?? '',
      seoDescription: entry.metaDescription ?? '',
    },
    'draft',
  )
  return { slug: saved.slug, action: 'created' }
}
