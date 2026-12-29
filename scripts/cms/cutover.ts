// Once, at go-live: create the cms tables, copy Payload's data into them and prove
// the copy. Stops at the first step that fails. With MEDIA_BASE_URL set, every
// copied image is also requested.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

for (const step of ['migrate', 'copy', 'verify']) {
  const script = fileURLToPath(new URL(`./${step}.ts`, import.meta.url))
  const { status } = spawnSync(process.execPath, ['--import', 'tsx', script], { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
console.log('CUTOVER_OK')
