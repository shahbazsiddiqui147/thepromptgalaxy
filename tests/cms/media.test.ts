import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { closeDb } from '@/db/client'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { AdminError } from '@/lib/admin/errors'
import * as library from '@/lib/media/library'
import { incrementName } from '@/lib/media/names'
import { mediaStore } from '@/lib/media/store'
import { seedPayload } from './fixtures'
import { createTestDatabase } from './helpers'
import expected from './media-expected.json' with { type: 'json' }
import { mediaInputs } from './media-inputs'

let db: Awaited<ReturnType<typeof createTestDatabase>>
let folder: string

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  process.env.DATABASE_URI = db.url
  folder = await mkdtemp(path.join(tmpdir(), 'tpg-media-test-'))
  process.env.MEDIA_DIR = folder
  delete process.env.R2_ENDPOINT
})

after(async () => {
  await closeDb()
  await db.drop()
  await rm(folder, { recursive: true, force: true })
})

const exists = (name: string) => access(path.join(folder, name)).then(() => true, () => false)
const png = async () => (await mediaInputs())[1].data

test('numbered names continue as Payload numbered them', () => {
  assert.equal(incrementName('photo.webp'), 'photo-1.webp')
  assert.equal(incrementName('photo-1.webp'), 'photo-2.webp')
  assert.equal(incrementName('shot-9.webp'), 'shot-10.webp')
})

test('names and sizes are the ones Payload produced for the same files', async () => {
  const inputs = await mediaInputs()
  for (const [i, input] of inputs.entries()) {
    const want = expected[i]
    const row = await library.uploadImage(input.data, input.name, 'x')
    assert.equal(row.filename, want.filename, input.name)
    assert.deepEqual([row.width, row.height, row.mimeType], [want.width, want.height, want.mimeType], input.name)
    assert.deepEqual([row.thumbFilename, row.thumbWidth, row.thumbHeight], [want.thumbnail!.filename, want.thumbnail!.width, want.thumbnail!.height], input.name)
    assert.deepEqual([row.cardFilename, row.cardWidth, row.cardHeight], [want.card!.filename, want.card!.width, want.card!.height], input.name)
    for (const name of [want.filename, want.thumbnail!.filename, want.card!.filename]) assert.ok(await exists(name), name)
  }
})

test('a file the database does not know about is never overwritten', async () => {
  await writeFile(path.join(folder, 'stray.webp'), 'keep me')
  await writeFile(path.join(folder, 'other-300x375.webp'), 'keep me too')
  const first = await library.uploadImage(await png(), 'stray.png', 'x')
  assert.equal(first.filename, 'stray-1.webp')
  const second = await library.uploadImage(await png(), 'other.png', 'x')
  assert.equal(second.filename, 'other-1.webp')
  assert.equal(await readFile(path.join(folder, 'stray.webp'), 'utf8'), 'keep me')
  assert.equal(await readFile(path.join(folder, 'other-300x375.webp'), 'utf8'), 'keep me too')
})

test('only raster images are accepted', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>')
  await assert.rejects(library.uploadImage(svg, 'x.svg', 'x'), AdminError)
  await assert.rejects(library.uploadImage(svg, 'x.png', 'x'), AdminError)
  await assert.rejects(library.uploadImage(Buffer.from('not an image'), 'x.png', 'x'), AdminError)
  await assert.rejects(library.uploadImage(Buffer.alloc(library.MAX_UPLOAD_BYTES + 1), 'x.png', 'x'), /20 MB/)
})

test('an image in use cannot be deleted, a free one goes with all its files', async () => {
  await assert.rejects(library.deleteMedia(1), /Ten/)
  await assert.rejects(library.deleteMedia(2), /Portrait/)
  await assert.rejects(library.deleteMedia(3), /site settings/i)
  const row = await library.uploadImage(await png(), 'free.png', 'x')
  await library.deleteMedia(row.id)
  assert.equal(await exists('free.webp'), false)
  assert.equal(await exists('free-300x375.webp'), false)
})

test('the library searches alt text and file names, and alt text can be edited', async () => {
  const row = await library.uploadImage(await png(), 'findable.png', 'A quiet harbour')
  assert.deepEqual((await library.listMedia({ q: 'harbour' })).docs.map((doc) => doc.id), [row.id])
  assert.deepEqual((await library.listMedia({ q: 'findab' })).docs.map((doc) => doc.id), [row.id])
  await library.updateAlt(row.id, '  A new description ')
  assert.equal((await library.listMedia({ q: 'new desc' })).docs[0].alt, 'A new description')
  await assert.rejects(library.updateAlt(row.id, '  '), AdminError)
})

test('with R2 configured, files go to the bucket and an existing key is refused', async () => {
  const objects = new Map<string, { type: string | undefined; size: number }>()
  const server = createServer((request, response) => {
    const key = decodeURIComponent(new URL(request.url!, 'http://x').pathname.replace(/^\/tpg-media\//, ''))
    const chunks: Buffer[] = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => {
      if (request.method === 'HEAD') response.writeHead(objects.has(key) ? 200 : 404).end()
      else if (request.method === 'PUT') {
        if (request.headers['if-none-match'] === '*' && objects.has(key)) {
          response.writeHead(412, { 'content-type': 'application/xml' }).end('<Error><Code>PreconditionFailed</Code></Error>')
        } else {
          objects.set(key, { type: request.headers['content-type'], size: Buffer.concat(chunks).length })
          response.writeHead(200, { etag: '"x"' }).end()
        }
      } else if (request.method === 'DELETE') {
        objects.delete(key)
        response.writeHead(204).end()
      } else response.writeHead(400).end()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  Object.assign(process.env, {
    R2_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    R2_BUCKET: 'tpg-media', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', MEDIA_BASE_URL: 'https://media.example.test',
  })
  try {
    const row = await library.uploadImage(await png(), 'in bucket.png', 'x')
    assert.deepEqual([...objects.keys()].sort(), ['in bucket-300x375.webp', 'in bucket.webp'])
    assert.equal(objects.get('in bucket.webp')!.type, 'image/webp')
    assert.ok(objects.get('in bucket.webp')!.size > 0)
    assert.equal(await mediaStore().has('in bucket.webp'), true)
    assert.equal(await mediaStore().has('nothing.webp'), false)
    await assert.rejects(mediaStore().put('in bucket.webp', Buffer.from('z')))
    await library.deleteMedia(row.id)
    assert.equal(objects.size, 0)
  } finally {
    delete process.env.R2_ENDPOINT
    server.close()
  }
})
