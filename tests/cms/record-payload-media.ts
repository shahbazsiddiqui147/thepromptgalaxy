// One-off: uploads mediaInputs() through Payload and records what it made. Delete with Payload.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mediaInputs } from './media-inputs'
import { createTestDatabase } from './helpers'

const db = await createTestDatabase()
process.env.DATABASE_URI = db.url
process.env.PAYLOAD_SECRET = 'recording-only'
const home = process.cwd()
const work = await mkdtemp(path.join(tmpdir(), 'tpg-media-'))
const { getPayload } = await import('payload')
const { default: config } = await import('../../src/payload.config')
const payload = await getPayload({ config })
process.chdir(work)

const out = []
for (const input of await mediaInputs()) {
  const doc = (await payload.create({
    collection: 'media',
    data: { alt: 'x' },
    file: { data: input.data, mimetype: input.mime, name: input.name, size: input.data.length },
  })) as any
  const size = async (s: any) => (s?.filename ? { filename: s.filename, width: s.width, height: s.height } : null)
  out.push({
    input: input.name, filename: doc.filename, mimeType: doc.mimeType, width: doc.width, height: doc.height,
    thumbnail: await size(doc.sizes?.thumbnail), card: await size(doc.sizes?.card),
  })
}
process.chdir(home)
await writeFile(fileURLToPath(new URL('./media-expected.json', import.meta.url)), JSON.stringify(out, null, 2) + '\n')
await rm(work, { recursive: true, force: true })
for (const row of out) console.log(row.input, '->', row.filename, `${row.width}x${row.height}`, row.thumbnail?.filename, row.card?.filename)
await payload.destroy?.()
await db.drop().catch(() => {})
process.exit(0)
