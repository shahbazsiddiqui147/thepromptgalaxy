// Once, at go-live: create the cms tables, copy Payload's data into them and prove
// the copy. Stops at the first step that fails. With MEDIA_BASE_URL set, every
// copied image is also requested.
import { spawnSync } from 'node:child_process'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

// .ts in the repository, where tsx runs it; .mjs in the production image (see bundle.mjs).
const extension = extname(fileURLToPath(import.meta.url))
const loader = extension === '.ts' ? ['--import', 'tsx'] : []

for (const step of ['migrate', 'copy', 'verify']) {
  const script = fileURLToPath(new URL(`./${step}${extension}`, import.meta.url))
  const { status } = spawnSync(process.execPath, [...loader, script], { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
console.log('CUTOVER_OK')
