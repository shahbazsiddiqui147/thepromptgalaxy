# Self-hosting on Coolify (branch `coolify`)

Everything here applies only to the Docker/Coolify build. Vercel ignores the Dockerfile and,
because `NEXT_OUTPUT` is unset there, builds exactly as before.

## Build and run

| | |
|---|---|
| Build | `docker build -t thepromptgalaxy .` (Coolify: Dockerfile build pack, repo root, branch `coolify`) |
| Start | `node server.js` (already the image `CMD`) |
| Port | `3000` (env `PORT`; the image sets `HOSTNAME=0.0.0.0`) |
| Health check | `GET /api/health/` with the trailing slash (`trailingSlash: true` redirects `/api/health`). Host `127.0.0.1`, not `localhost`, which is `::1` in the container |
| Build memory | the image caps Node at 6 GB (`--max-old-space-size=6144`); give the builder ~8 GB free |

The build needs **no** database or secret. `DATABASE_URI` and `PAYLOAD_SECRET` are set to placeholders
inside the build stage only. Because there is no database at build time, every page that reads the CMS
is rendered per request (`export const dynamic = 'force-dynamic'`), not prerendered or cached for an hour
as on Vercel. If the database is on another machine, each page view costs a few queries over the network.

## Runtime environment variables (names only)

| Variable | Required | Used for |
|---|---|---|
| `DATABASE_URI` | yes | Postgres connection string for Payload (the app reads only this one; the other `POSTGRES_*`/`PG*`/`DATABASE_URL*` variables Vercel's Neon integration adds are unused) |
| `PAYLOAD_SECRET` | yes | Signs Payload and customer login tokens. Reuse the current production value or every user is logged out |
| `BLOB_READ_WRITE_TOKEN` | yes while media lives in Vercel Blob | Uploads (including the browser direct-to-Blob upload), and deleting replaced uploads. If unset the Blob plugin turns itself off and new uploads go to the container's `./media` folder, which is lost on redeploy |
| `NODE_ENV` | set by the image | `production`; this turns off Payload's schema push (see below) and makes the studio login cookie `Secure`, so the site must be served over HTTPS |
| `PORT`, `HOSTNAME` | set by the image | Where the server listens |

## Schema and migrations

The repo contains **no migration files**. The production schema was created by Payload's development
"push", which Payload disables when `NODE_ENV=production` (checked in `@payloadcms/db-postgres` 3.85.2: push runs only when `NODE_ENV !== 'production'`), so a fresh
Postgres stays empty. Choose one:

1. **Copy the existing database (simplest).** `pg_dump` the Neon database and restore it into the new
   Postgres. This carries the schema and all content. Nothing else is needed to start.
2. **Create the schema from migrations (for a clean start and for future changes).**
   Generate a baseline against an empty scratch database, commit `src/migrations/`, then apply it:
   `pnpm payload migrate:create baseline` (needs `DATABASE_URI` and `PAYLOAD_SECRET`; run with
   `NODE_ENV=production` so push stays off), then `pnpm payload migrate` on the target.
   Run migrations with the `migrator` Dockerfile target, because the runtime image has no Payload CLI:
   `docker build --target migrator -t thepromptgalaxy-migrate .` then
   `docker run --rm -e DATABASE_URI=... -e PAYLOAD_SECRET=... thepromptgalaxy-migrate`.

Do not run migrations or `push` as part of the build. After option 1, add migrations before the first
schema change so later deployments stay reproducible.

## Things that depend on Vercel

- **Vercel Blob** (`@payloadcms/storage-vercel-blob`, `@vercel/blob`): all media. Existing media URLs in the
  database point at `*.public.blob.vercel-storage.com`, so keep the Blob store (and its token) until media is
  moved. Large uploads go straight from the browser to Blob using a short-lived token issued by
  `/api/vercel-blob-client-upload-route` (served by Payload); the completion callback is empty, so no public
  callback URL is needed.
- **Image optimisation:** `next/image` now runs on the server with `sharp`. It fetches Blob images and
  resizes them, using CPU on the VPS; the cache is `.next/cache/images` inside the container (mount a volume
  there to keep it across deployments).
- **Caching:** Vercel's 1-hour page cache (ISR) is gone; see above.
- Nothing else: no Vercel Analytics or Speed Insights package, no cron jobs (`vercel.json` only sets the
  build command), no `VERCEL_*` variables, no middleware or Edge runtime.
