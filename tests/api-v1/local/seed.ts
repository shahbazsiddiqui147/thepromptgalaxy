// Sample data for a THROWAWAY local database. Refuses a non-local address and any
// database that already has users (a tunnel to production also looks local).
//
// 1. docker run -d --name tpg-api-test -e POSTGRES_USER=tpg -e POSTGRES_DB=tpg \
//      -e POSTGRES_PASSWORD=<any> -p 127.0.0.1:55432:5432 postgres:17-alpine
// 2. .env: DATABASE_URI for that container, PAYLOAD_SECRET, LOCAL_ADMIN_PASSWORD
//    (random values), API_RATE_LIMIT_PER_MINUTE=1000
// 3. NODE_ENV=production pnpm payload migrate
// 4. NODE_ENV=production node --env-file=.env --import tsx tests/api-v1/local/seed.ts
// 5. next build && next start -p 3111, then
//    node --env-file=.env --import tsx tests/api-v1/local/check.ts http://127.0.0.1:3111
import sharp from 'sharp'
import { getPayload } from 'payload'
import config from '../../../src/payload.config'
import { LOCAL_ADMIN } from './admin'

const target = new URL(process.env.DATABASE_URI ?? 'postgres://missing')
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw new Error(`Refusing to seed ${target.hostname}`)
if (process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Refusing to seed with a Blob token set')

const payload = await getPayload({ config })
if ((await payload.count({ collection: 'users' })).totalDocs > 0) {
  throw new Error('Refusing to seed: this database already has users. Use a new, empty one.')
}

async function image(name: string, color: string) {
  const data = await sharp({ create: { width: 1200, height: 900, channels: 3, background: color } }).png().toBuffer()
  return payload.create({
    collection: 'media',
    data: { alt: `${name} sample` },
    file: { data, mimetype: 'image/png', name: `${name}.png`, size: data.length },
  })
}

await payload.create({ collection: 'users', data: { ...LOCAL_ADMIN, name: 'Local Admin' } as never })

const portrait = await payload.create({ collection: 'subjects', data: { name: 'Portrait Photography', sortOrder: 1 } as never })
const couple = await payload.create({ collection: 'subjects', data: { name: 'Couple Photography', sortOrder: 2 } as never })
const realistic = await payload.create({ collection: 'art-styles', data: { name: 'Realistic', sortOrder: 1, colorHex: '#224466' } as never })
const cinematic = await payload.create({ collection: 'art-styles', data: { name: 'Cinematic', sortOrder: 2 } as never })
const chatgpt = await payload.create({ collection: 'tools', data: { name: 'ChatGPT', vendor: 'OpenAI', sortOrder: 1 } as never })
const gemini = await payload.create({ collection: 'tools', data: { name: 'Gemini', vendor: 'Google', sortOrder: 2 } as never })
await payload.create({ collection: 'tools', data: { name: 'Retired Tool', sortOrder: 3, active: false } as never })
const single = await payload.create({ collection: 'content-types', data: { name: 'Single Prompt', usesSteps: false } as never })
const chain = await payload.create({ collection: 'content-types', data: { name: 'Prompt Chain', usesSteps: true } as never })

const cover = await image('cover', '#c08030')
const result = await image('result', '#3060a0')

type Extra = Record<string, unknown>
async function prompt(title: string, extra: Extra = {}, draft = false) {
  return payload.create({
    collection: 'prompts',
    draft,
    data: {
      title,
      blurb: `${title} blurb`,
      subject: portrait.id,
      artStyle: realistic.id,
      contentType: single.id,
      tools: [{ tool: chatgpt.id, fit: 'great' }],
      promptText: `${title} prompt text`,
      contentRating: 'general',
      _status: draft ? 'draft' : 'published',
      ...extra,
    } as never,
  })
}

await prompt('Golden Hour Portrait', {
  publishedAt: '2026-12-01T10:00:00.000Z',
  tools: [{ tool: chatgpt.id, fit: 'great' }, { tool: gemini.id, fit: 'good' }],
  referenceRequired: true,
  referenceNote: 'Face only',
  coverImage: cover.id,
  exampleResults: [{ image: result.id, note: 'first run' }],
  quickAnswer: 'A warm evening portrait.',
  faqs: [{ question: 'Which photo works best?', answer: 'A clear front view.' }],
  seo: { metaTitle: 'must not appear in the API' },
})
await prompt('Beach Couple', {
  publishedAt: '2026-12-02T10:00:00.000Z',
  subject: couple.id,
  artStyle: cinematic.id,
  tools: [{ tool: gemini.id, fit: 'great' }],
})
await prompt('Studio Chain', {
  publishedAt: '2026-12-03T10:00:00.000Z',
  artStyle: cinematic.id,
  contentType: chain.id,
  promptText: null,
  steps: [
    { label: 'Base', note: 'Set the scene', promptText: 'step one', exampleResult: result.id },
    { label: 'Relight', note: 'Change the light', promptText: 'step two' },
  ],
})
await prompt('Teen Festival', { publishedAt: '2026-12-04T10:00:00.000Z', subject: couple.id, contentRating: 'teen' })
await prompt('Mature Boudoir', { publishedAt: '2026-12-05T10:00:00.000Z', contentRating: 'mature' })
await prompt('Unfinished Draft', {}, true)
// Two with the same publish time, to prove the cursor neither skips nor repeats.
await prompt('Twin One 100% Sharp', { publishedAt: '2026-11-20T10:00:00.000Z' })
await prompt('Twin Two', { publishedAt: '2026-11-20T10:00:00.000Z' })
// No publishedAt given: the hook must stamp it.
await prompt('Fresh Today')

console.log('seeded')
process.exit(0)
