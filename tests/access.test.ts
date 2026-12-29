// Every way into the admin checks the sign-in for itself. A layout redirect is not
// enough: pages render alongside their layout, and server actions and route
// handlers can be called directly. New files are checked automatically.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SRC = fileURLToPath(new URL('../src', import.meta.url))

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((file) => file.replaceAll(path.sep, '/'))
  .filter((file) => /\.tsx?$/.test(file))
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8').replaceAll('\r\n', '\n')

/** Each top-level function with its source, up to the closing brace in column one. */
const functions = (source: string) =>
  [...source.matchAll(/^(export )?(default )?(async )?function (\w+)[\s\S]*?^}/gm)].map((match) => ({
    name: match[4],
    exported: Boolean(match[1]),
    body: match[0],
  }))

// Signing in and out cannot require being signed in.
const OPEN_ACTIONS = ['loginAction', 'logoutAction']
// Sign-in for visitors: public by design.
const VISITOR_ACTIONS = 'lib/customerActions.ts'

const serverFiles = files.filter((file) => /^\s*['"]use server['"]/m.test(read(file)))

test('server actions live only where this test looks', () => {
  const elsewhere = serverFiles.filter((file) => !file.startsWith('lib/admin/actions/') && file !== VISITOR_ACTIONS)
  assert.deepEqual(elsewhere, [])
})

test('every admin action checks the sign-in', () => {
  const actionFiles = serverFiles.filter((file) => file.startsWith('lib/admin/actions/'))
  assert.ok(actionFiles.length >= 5)
  for (const file of actionFiles) {
    const source = read(file)
    assert.doesNotMatch(source, /^export const /m, `${file}: write actions as functions so they can be checked`)
    const all = functions(source)
    // A file may share a helper that does the check for its actions.
    const guards = ['requireAdmin', ...all.filter((f) => !f.exported && f.body.includes('await requireAdmin()')).map((f) => f.name)]
    const exported = all.filter((f) => f.exported)
    assert.equal(exported.length, source.match(/^export (async )?function /gm)?.length ?? 0, `${file}: an action was not parsed`)
    for (const { name, body } of exported) {
      if (OPEN_ACTIONS.includes(name)) continue
      assert.ok(guards.some((guard) => body.includes(`await ${guard}(`)), `${file}: ${name} does not check the sign-in`)
    }
  }
})

test('every admin page checks the sign-in', () => {
  const pages = files.filter((file) => file.startsWith('app/(admin)/admin/(app)/') && file.endsWith('/page.tsx'))
  assert.ok(pages.length > 25)
  const shared = read('components/dashboard/TaxonomyScreens.tsx')
  for (const screen of functions(shared).filter((f) => f.exported)) {
    assert.ok(screen.body.includes('await requireAdmin()'), `TaxonomyScreens: ${screen.name} does not check the sign-in`)
  }
  for (const file of pages) {
    assert.match(read(file), /await requireAdmin\(\)|<Taxonomy(List|Editor)\b/, `${file} does not check the sign-in`)
  }
})

test('every admin endpoint checks the sign-in', () => {
  const routes = files.filter((file) => file.startsWith('app/(admin)/') && file.endsWith('/route.ts'))
  assert.ok(routes.length >= 4)
  for (const file of routes) {
    assert.match(read(file), /\badminRoute\(|await getAdmin\(\)/, `${file} does not check the sign-in`)
  }
  assert.match(read('lib/admin/route.ts'), /getAdmin\(\)/)
})
