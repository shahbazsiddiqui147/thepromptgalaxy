// Starts the real site on a throwaway database and reads every page the way a crawler would.
// Slow (the pages are compiled as they are asked for), and needs no build.
import assert from 'node:assert/strict'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkUrls } from '../../scripts/check-urls.mjs'
import { copyFromPayload } from '@/db/copy'
import { migrateCms } from '@/db/migrate'
import { seedPayload } from './fixtures'
import { createTestDatabase } from './helpers'

const root = fileURLToPath(new URL('../../', import.meta.url))
// `next dev` rewrites this tracked file; it is put back afterwards.
const nextEnv = `${root}next-env.d.ts`

let db: Awaited<ReturnType<typeof createTestDatabase>>
let server: ChildProcess
let base: string
let log = ''
let nextEnvBefore: string

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo
      probe.close(() => resolve(port))
    })
  })

before(async () => {
  db = await createTestDatabase()
  await seedPayload(db.pool)
  await migrateCms(db.pool)
  await copyFromPayload(db.pool)
  // A third published prompt in one category and style, so their shared page exists.
  await db.pool.query(`
    INSERT INTO cms.prompts (id, title, slug, blurb, category_id, style_id, content_type_id, prompt_text, status, published_at)
    VALUES (20, 'Third', 'third', 'blurb', 5, 3, 1, 'text', 'published', '2026-03-01')`)

  nextEnvBefore = await readFile(nextEnv, 'utf8')
  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, [`${root}node_modules/next/dist/bin/next`, 'dev', '--webpack', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: root,
    env: { ...process.env, DATABASE_URI: db.url, MEDIA_BASE_URL: 'https://media.example.test', NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: '--no-deprecation' },
    detached: process.platform !== 'win32',
  })
  server.stdout!.on('data', (chunk) => (log += chunk))
  server.stderr!.on('data', (chunk) => (log += chunk))

  for (const deadline = Date.now() + 240_000; ; ) {
    const health = await fetch(`${base}/api/health/`).catch(() => null)
    if (health?.ok) break
    if (server.exitCode !== null || Date.now() > deadline) throw new Error(`The site did not start:\n${log}`)
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}, { timeout: 300_000 })

after(async () => {
  // next dev runs the site in a child of its own, so the whole tree is stopped.
  if (server?.pid && server.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/t', '/f'])
    else process.kill(-server.pid)
  }
  if (nextEnvBefore) await writeFile(nextEnv, nextEnvBefore)
  await db?.drop()
})

test('every kind of page is in the sitemap this test reads', async () => {
  const xml = await (await fetch(`${base}/sitemap.xml`)).text()
  const paths = [...xml.matchAll(/<loc>https:\/\/thepromptgalaxy\.com([^<]*)<\/loc>/g)].map((match) => match[1])
  const fixed = ['/', '/tool/', '/style/', '/about/', '/contact/', '/privacy/', '/submit/', '/chains/']
  const fromData = ['/portrait/', '/tool/chatgpt/', '/style/retro/', '/portrait/retro/', '/portrait/retro/ten/']
  for (const path of [...fixed, ...fromData]) assert.ok(paths.includes(path), `${path} is not in ${paths.join(' ')}`)
})

test('every page in the sitemap has its social card tags', { timeout: 600_000 }, async () => {
  const xml = await (await fetch(`${base}/sitemap.xml`)).text()
  const addresses = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
  const tag = (html: string, name: string) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1]
  const images = new Map<string, string | undefined>()
  for (const address of addresses) {
    const path = new URL(address).pathname
    const html = await (await fetch(base + path)).text()
    for (const name of ['og:title', 'og:description', 'og:site_name', 'og:image', 'og:image:alt', 'twitter:title', 'twitter:description', 'twitter:image']) {
      assert.ok(tag(html, name), `${path} has no ${name}`)
    }
    assert.equal(tag(html, 'og:url'), address, path)
    assert.equal(tag(html, 'twitter:card'), 'summary_large_image', path)
    assert.equal(tag(html, 'og:title'), html.match(/<title>([^<]*)<\/title>/)?.[1], path)
    images.set(path, tag(html, 'og:image'))
  }
  // A prompt is previewed with its example output; every other page with the site's card.
  assert.equal(images.get('/portrait/retro/ten/'), 'https://media.example.test/example.webp')
  assert.equal(images.get('/about/'), 'https://thepromptgalaxy.com/og-default.png')
  const card = await fetch(`${base}/og-default.png`)
  assert.equal(card.headers.get('content-type'), 'image/png')
})

test('every page names its sitemap address as canonical and no address has lost its slash', { timeout: 600_000 }, async () => {
  assert.deepEqual(await checkUrls(base), [], log.slice(-4000))
})
