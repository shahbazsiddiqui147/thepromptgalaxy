# Custom CMS, phase 5: remove Payload

Spec: `../specs/2026-12-29-custom-cms-design.md`, section 8. Executed inline. Nothing is deployed.

**Goal:** the app installs, tests, builds and runs with no Payload in it, from a new Dockerfile.

## Removed

- Packages: `payload`, the five `@payloadcms/*`, `graphql`, `lucide-react`.
- Code: collections, globals, the old admin components, Payload's migrations and generated types,
  `payload.config.ts`, and the four `lib` helpers only they used.
- Tooling that needed Payload: the seed, the CLI keep-alive, the old-against-new comparison (its
  results are recorded in phase 2), the API end-to-end seed and checks, and the media name recorder.
- All of it is in Git history, and `coolify` still runs it.

## Kept until clean-up (phase 8)

`src/db/{copy,verify}.ts`, `src/db/sql`, the Payload table fixtures and their tests: cutover needs
them. Payload's tables stay in the database, so rolling back is a redeploy.

## Changed

- `tests/access.test.ts` now fails if an admin page, action or endpoint does not check the sign-in.
- Dockerfile: no build-time placeholders; scripts run with `node --run`; the migrator applies `cms`
  migrations, and `scripts/cms/cutover.ts` does the one-time copy and proof.

## Checked

- [x] Clean install from the staged files, then type check, all suites and a build without a database.
- [x] Both images built. Cutover command run against a database holding Payload-shaped tables.
- [x] App container: pages, API, sign-in, contact and submit posts, upload with resized copies, reset
  script, health check.

## Noted

- The build still downloads the Archivo font from Google (`next/font/google`), as before. One Docker
  build failed once without a kept log, then passed five times. Committing the font file would remove
  that network dependency.
