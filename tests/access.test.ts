// Guards against the hole fixed in this file's first commit: Payload lets ANY
// logged-in account write unless a collection says otherwise, and anyone can
// register as a customer. Every collection file is checked, including new ones.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { test } from 'node:test'

type Rule = (args: { req: { user: unknown } }) => unknown
type Config = { slug: string; access?: Record<string, Rule | undefined> }

const load = async (folder: string): Promise<Config[]> => {
  const dir = new URL(`../src/${folder}/`, import.meta.url)
  return Promise.all(
    readdirSync(dir)
      .filter((file) => file.endsWith('.ts'))
      .map(async (file) => Object.values(await import(new URL(file, dir).href))[0] as Config),
  )
}

const collections = await load('collections')
const globals = await load('globals')

const anonymous = { req: { user: null } }
const customer = { req: { user: { id: 5, collection: 'customers' } } }
const staff = { req: { user: { id: 1, collection: 'users' } } }

function rule(config: Config, operation: string): Rule {
  const found = config.access?.[operation]
  assert.ok(found, `${config.slug}.access.${operation} is missing: Payload would allow any logged-in account`)
  return found
}

test('only staff can create, change or delete content', async () => {
  for (const config of collections) {
    for (const operation of ['create', 'update', 'delete']) {
      const check = rule(config, operation)
      assert.equal(await check(staff), true, `staff lost ${operation} on ${config.slug}`)
      // Public signup is the one deliberate exception.
      if (config.slug === 'customers' && operation === 'create') continue
      for (const who of [anonymous, customer]) {
        const allowed = await check(who)
        if (config.slug === 'customers' && operation === 'update' && who === customer) {
          assert.deepEqual(allowed, { id: { equals: 5 } }, 'a customer may only edit their own record')
        } else {
          assert.equal(allowed, false, `${config.slug}.${operation} is open to ${who.req.user ? 'customers' : 'anyone'}`)
        }
      }
    }
  }
  for (const config of globals) assert.equal(await rule(config, 'update')(customer), false, config.slug)
})

test('customers cannot see staff accounts, drafts or version history', async () => {
  const bySlug = (slug: string) => collections.find((config) => config.slug === slug)!
  assert.equal(await rule(bySlug('users'), 'read')(customer), false)
  assert.equal(await rule(bySlug('users'), 'unlock')(customer), false)
  assert.equal(await rule(bySlug('customers'), 'unlock')(customer), false)
  assert.equal(await rule(bySlug('prompts'), 'readVersions')(customer), false)
  assert.deepEqual(await rule(bySlug('prompts'), 'read')(customer), { _status: { equals: 'published' } })
})
