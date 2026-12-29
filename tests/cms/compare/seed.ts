// Adds the awkward cases, and the Batch 1 prompts when the drafts are present, to the
// throwaway database that tests/api-v1/local/seed.ts has already filled. Payload's own
// API writes them, so the old site reads them exactly as it would real data.
//
//   node --env-file=<env> --import tsx tests/cms/compare/seed.ts
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { getPayload } from 'payload'
import config from '../../../src/payload.config'

const target = new URL(process.env.DATABASE_URI ?? 'postgres://missing')
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw new Error(`Refusing to seed ${target.hostname}`)
if (process.env.R2_ENDPOINT) throw new Error('Refusing to seed with R2 storage configured')
export const CUSTOMER_PASSWORD = 'compare-customer-password'

const payload = await getPayload({ config })
if ((await payload.count({ collection: 'customers' })).totalDocs > 0) throw new Error('Already seeded.')

type Data = Record<string, unknown>
const create = (collection: string, data: Data, draft = false) =>
  payload.create({ collection: collection as never, data: data as never, draft }) as Promise<{ id: number }>
const update = (collection: string, id: number, data: Data, draft = false) =>
  payload.update({ collection: collection as never, id, data: data as never, draft })
const find = async (collection: string, field: string, value: string) => {
  const { docs } = await payload.find({ collection: collection as never, where: { [field]: { equals: value } }, limit: 1 })
  if (!docs[0]) throw new Error(`${collection} ${value} not found`)
  return (docs[0] as { id: number }).id
}

// Smaller than both generated sizes.
const small = await sharp({ create: { width: 300, height: 375, channels: 3, background: '#557755' } }).png().toBuffer()
const tiny = await payload.create({
  collection: 'media',
  data: { alt: 'small "quoted" image' },
  file: { data: small, mimetype: 'image/png', name: 'small image (1).png', size: small.length },
})
const cover = await find('media', 'alt', 'cover sample')
const result = await find('media', 'alt', 'result sample')

const portrait = await find('subjects', 'slug', 'portrait-photography')
const realistic = await find('art-styles', 'slug', 'realistic')
const chatgpt = await find('tools', 'slug', 'chatgpt')
const retired = await find('tools', 'slug', 'retired-tool')
const single = await find('content-types', 'slug', 'single-prompt')
const chainType = await find('content-types', 'slug', 'prompt-chain')
const golden = await find('prompts', 'slug', 'golden-hour-portrait')
const beach = await find('prompts', 'slug', 'beach-couple')
const studio = await find('prompts', 'slug', 'studio-chain')
const twin = await find('prompts', 'slug', 'twin-two')
const unfinished = await find('prompts', 'slug', 'unfinished-draft')
const admin = (await payload.find({ collection: 'users', limit: 1 })).docs[0].id

// Empty taxonomies, descriptions and colours.
await create('subjects', { name: 'Empty Category', sortOrder: 3, description: 'Nothing here yet.' })
await create('art-styles', { name: 'Empty Style', sortOrder: 3, wordChoiceGuide: { helps: [{ word: 'soft' }], hurts: [] } })
await create('tools', { name: 'Unused Tool', sortOrder: 4, vendor: 'Nobody' })
await update('subjects', portrait, { description: 'Portraits, from studio headshots to golden hour.', colorHex: '#884422' })

await update('prompts', golden, {
  similarPrompts: [studio, unfinished, beach],
  verification: { verifiedBy: admin, lastVerified: '2026-12-20T09:00:00.000Z' },
  article: { heading: 'How this look works' },
  referenceImage: tiny.id,
  seo: { metaTitle: 'Golden hour portrait prompt for a warm evening look', metaDescription: 'Make a warm golden hour portrait.' },
  faqs: [
    { question: 'Which photo works best?', answer: 'A clear front view.' },
    { question: 'Does it keep my face?', answer: 'Yes, when the upload is sharp.' },
  ],
})
await update('prompts', beach, { coverImage: tiny.id, exampleResults: [{ image: tiny.id }] })
await update('prompts', twin, { tools: [{ tool: retired, fit: 'good' }, { tool: chatgpt, fit: 'great' }] })
await create('prompts', {
  title: 'Second Chain', blurb: 'Two more steps', subject: portrait, artStyle: realistic, contentType: chainType,
  tools: [{ tool: chatgpt, fit: 'good' }], contentRating: 'general', _status: 'published', publishedAt: '2026-10-01T10:00:00.000Z',
  steps: [{ label: 'One', note: 'first', promptText: 'alpha', exampleResult: cover }],
})
// An edit saved as a draft on a draft: the old main row goes stale.
await update('prompts', unfinished, { title: 'Unfinished Draft, edited', blurb: 'newer' }, true)

await payload.updateGlobal({
  slug: 'ad-settings',
  data: { enabled: true, leaderboardCode: '<div class="ad">top</div>', inContentCode: '<div class="ad">middle</div>', sidebarCode: '<div class="ad">side</div>' } as never,
})
await payload.updateGlobal({ slug: 'site-settings', data: { logo: cover, favicon: tiny.id } as never })

// The real Batch 1 text, when the local review files are here.
const manifest = await readFile(new URL('../../../content-drafts/batch-1/manifest.json', import.meta.url), 'utf8').then(JSON.parse, () => null)
if (manifest) {
  const ids = new Map<string, number>()
  for (const item of manifest.subjects) ids.set(item.name, (await create('subjects', item)).id)
  for (const item of manifest.artStyles) ids.set(item.name, (await create('art-styles', item)).id)
  let day = 0
  for (const item of manifest.prompts) {
    for (const [collection, name] of [['subjects', item.category], ['art-styles', item.style]] as const) {
      if (ids.has(name)) continue
      const { docs } = await payload.find({ collection, where: { name: { equals: name } }, limit: 1 })
      ids.set(name, docs[0]?.id ?? (await create(collection, { name })).id)
    }
    day += 1
    await create('prompts', {
      title: item.title, slug: item.slug, blurb: item.blurb, subject: ids.get(item.category), artStyle: ids.get(item.style),
      contentType: single, tools: [{ tool: chatgpt, fit: 'good' }], referenceRequired: true, referenceNote: item.referenceNote,
      referenceImage: day % 3 === 0 ? result : undefined, coverImage: day % 2 === 0 ? cover : result,
      exampleResults: [{ image: day % 2 === 0 ? cover : result }], promptText: item.promptText, quickAnswer: item.quickAnswer,
      faqs: item.faqs, seo: { metaTitle: item.metaTitle }, contentRating: 'general', _status: 'published',
      publishedAt: new Date(Date.UTC(2026, 8, day, 10)).toISOString(),
    })
  }
}

const customer = await create('customers', { name: 'Compare One', email: 'one@example.test', password: CUSTOMER_PASSWORD, savedPrompts: [golden, studio, unfinished, twin] })
await create('customers', { name: 'Compare Two', email: 'two@example.test', password: CUSTOMER_PASSWORD, savedPrompts: [studio] })

console.log(`seeded customer ${customer.id}${manifest ? `, ${manifest.prompts.length} Batch 1 prompts` : ''}`)
process.exit(0)
