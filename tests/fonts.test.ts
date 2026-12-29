// The site font is served from this repo: building needs no download, and a
// visitor's browser asks Google for nothing before they have consented.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SRC = fileURLToPath(new URL('../src', import.meta.url))
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(tsx?|css)$/.test(file))

test('nothing loads a font from Google', () => {
  for (const file of files) {
    assert.doesNotMatch(readFileSync(path.join(SRC, file), 'utf8'), /next\/font\/google|fonts\.(googleapis|gstatic)\.com/, file)
  }
})

test('the font files are in the repo, with their licence', () => {
  const folder = path.join(SRC, 'assets/fonts/archivo')
  for (const subset of ['latin', 'latin-ext', 'vietnamese']) {
    assert.equal(readFileSync(path.join(folder, `archivo-${subset}.woff2`)).subarray(0, 4).toString(), 'wOF2', subset)
  }
  assert.match(readFileSync(path.join(folder, 'OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/)
})
