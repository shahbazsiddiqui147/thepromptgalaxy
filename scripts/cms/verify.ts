// Usage: pnpm cms:verify [--media=https://media.example.com]
// With --media (or MEDIA_BASE_URL set) every copied file is also requested.
import { checkMediaUrls, verifyCopy } from '../../src/db/verify'
import { run } from './db'

await run(async (pool) => {
  let failed = false
  for (const { table, source, copied, differing } of await verifyCopy(pool)) {
    const bad = differing.length > 0 || source !== copied
    failed ||= bad
    console.log(`${bad ? 'DIFFERS' : 'ok     '} ${table.padEnd(16)} source=${source} copied=${copied}${bad ? ` rows: ${differing.slice(0, 20).join(', ')}` : ''}`)
  }

  const base = process.argv.find((arg) => arg.startsWith('--media='))?.slice('--media='.length) || process.env.MEDIA_BASE_URL
  if (base) {
    const media = await checkMediaUrls(pool, base)
    failed ||= media.failed.length > 0
    console.log(`${media.failed.length ? 'DIFFERS' : 'ok     '} media files      checked=${media.checked} failed=${media.failed.length}`)
    for (const { file, status } of media.failed.slice(0, 20)) console.log(`        ${status} ${file}`)
  } else {
    console.log('skipped media files (pass --media=<base url> to check them)')
  }

  if (failed) process.exitCode = 1
  console.log(failed ? 'VERIFY_FAILED' : 'VERIFY_OK')
})
