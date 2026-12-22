// pnpm api:snapshot -- rewrites the committed contract, but refuses if the change would break v1 clients.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { buildOpenApi } from '@/lib/api/v1/openapi'
import { breakingChanges } from './compat'

const file = new URL('../../src/lib/api/v1/openapi.snapshot.json', import.meta.url)
const current = JSON.parse(JSON.stringify(buildOpenApi()))

if (existsSync(file)) {
  const problems = breakingChanges(JSON.parse(readFileSync(file, 'utf8')), current)
  if (problems.length) {
    console.error(`Breaking change to /api/v1, snapshot not updated:\n${problems.join('\n')}`)
    process.exit(1)
  }
}
writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`)
console.log('Snapshot written.')
