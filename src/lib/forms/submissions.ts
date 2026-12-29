/**
 * A prompt sent in by a visitor. Its image is checked, re-encoded (which drops
 * metadata such as location) and held in the database: nothing a stranger sends
 * reaches the media domain until an admin approves it.
 */
import { count, eq } from 'drizzle-orm'
import sharp from 'sharp'
import { getDb } from '@/db/client'
import { categories, promptSubmissions, styles, submissionImages, tools } from '@/db/schema'
import { IMAGE_MAX_BYTES, PROMPT_MAX, TITLE_MAX } from './fields'
import { checkPace, checkQuota, claimQuota, clearOldAddresses, emailAddress, FormError, hashAddress, isBot, required, type Fields } from './guard'

/** A ceiling on what strangers can pile up, however many addresses they use. */
const MAX_WAITING = 200
const WRONG_TYPE = 'The example image must be a JPG, PNG or WebP.'

async function prepare(file: Buffer) {
  if (file.length > IMAGE_MAX_BYTES) throw new FormError('The example image can be at most 5 MB.')
  // A small file can still unpack to a huge picture, hence the pixel limit.
  const open = () => sharp(file, { limitInputPixels: 40_000_000 })
  try {
    const { format } = await open().metadata()
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new FormError(WRONG_TYPE)
    for (const quality of [88, 70]) {
      const { data, info } = await open().rotate().resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true })
      if (data.length <= IMAGE_MAX_BYTES) return { data, width: info.width, height: info.height }
    }
    throw new FormError('That image is too detailed to store. Send a smaller one.')
  } catch (error) {
    if (error instanceof FormError) throw error
    throw new FormError(WRONG_TYPE)
  }
}

const idOf = (value: string | undefined) => (/^\d{1,9}$/.test(value ?? '') ? Number(value) : 0)

async function known(table: typeof categories | typeof styles | typeof tools, value: string | undefined, label: string): Promise<number> {
  const t = table as typeof categories
  const [row] = await getDb().select({ id: t.id }).from(t).where(eq(t.id, idOf(value)))
  if (!row) throw new FormError(`Choose ${label} from the list.`)
  return row.id
}

export async function receiveSubmission(fields: Fields, file: Buffer | null, address: string, now = new Date()): Promise<void> {
  if (isBot(fields)) return
  checkPace(fields)
  const title = required(fields, 'title', TITLE_MAX, 'a title')
  const promptText = required(fields, 'prompt', PROMPT_MAX, 'the prompt text')
  const typed = (fields.email ?? '').trim()
  const email = typed ? emailAddress(typed) : null
  const categoryId = await known(categories, fields.category, 'a category')
  const toolId = await known(tools, fields.tool, 'a tool')
  const styleId = fields.style ? await known(styles, fields.style, 'an art style') : null
  if (!file?.length) throw new FormError('Add an example image of what the prompt made.')

  const db = getDb()
  const ipHash = hashAddress(address)
  // Checked before the image work, so a flood costs little, and again when saving.
  await checkQuota(db, promptSubmissions, ipHash, now)
  const image = await prepare(file)

  await db.transaction(async (tx) => {
    await claimQuota(tx, promptSubmissions, ipHash, now)
    const [{ waiting }] = await tx.select({ waiting: count() }).from(promptSubmissions).where(eq(promptSubmissions.state, 'pending'))
    if (waiting >= MAX_WAITING) throw new FormError('We are not taking submissions just now. Please try again later.')
    const [{ id }] = await tx
      .insert(promptSubmissions)
      .values({ title, promptText, isChain: fields.kind === 'chain', categoryId, toolId, styleId, email, ipHash, createdAt: now })
      .returning({ id: promptSubmissions.id })
    await tx.insert(submissionImages).values({ submissionId: id, mimeType: 'image/webp', createdAt: now, ...image })
  })
  await clearOldAddresses(now)
}
