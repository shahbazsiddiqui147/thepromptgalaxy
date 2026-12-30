// Turns the database tools into plain JavaScript that the production image can run:
// it has Node and `pg`, but no TypeScript tooling. The Dockerfile puts the result in
// /app/cms, so one image serves the site and does the go-live copy:
//
//   node cms/cutover.mjs
//
// Usage: node scripts/cms/bundle.mjs <output folder>
import { cp } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../..', import.meta.url))

export async function bundleTools(out) {
  await build({
    absWorkingDir: root,
    entryPoints: ['migrate', 'copy', 'verify', 'cutover'].map((name) => `scripts/cms/${name}.ts`),
    outdir: path.resolve(out),
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    // Already in the image, and it does not survive being bundled into an ES module.
    external: ['pg'],
    logLevel: 'warning',
  })
  // The tools find these next to themselves.
  for (const folder of ['migrations', 'sql']) await cp(path.join(root, 'src/db', folder), path.join(out, folder), { recursive: true })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2]
  if (!out) {
    console.error('Usage: node scripts/cms/bundle.mjs <output folder>')
    process.exit(1)
  }
  await bundleTools(out)
}
