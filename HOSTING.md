# Hosting: thepromptgalaxy.com

thepromptgalaxy.com (Next.js 16 + Payload 3.85) runs on the Contabo VPS (Coolify v4) at **77.216.249.58**. It moved from Vercel on Dec 13, 2026.

## Where it runs

| Item | Value |
| --- | --- |
| Coolify project / environment | My first project / production |
| App | `thepromptgalaxy-web`, uuid `het0plxrqlygpnat0zmtnkfu` |
| Repo / branch | `shahbazsiddiqui147/thepromptgalaxy` (public), branch **`coolify`** |
| Build | Dockerfile build pack (Node 22 alpine, pnpm, Next standalone), port 3000, health check `/api/health/` (the trailing slash matters) |
| Memory limit | 3 GB at runtime. The build uses a 6 GB Node heap. |
| Database | `thepromptgalaxy-db`, uuid `6vfbj6mvs9r8lcetozucbvv5`, PostgreSQL 17, internal only. Copied from Neon on Dec 13, 2026. |
| Volume | `het0plxrqlygpnat0zmtnkfu-tpg-image-cache` mounted at `/app/.next/cache/images` (Next image cache) |
| Domains | `https://thepromptgalaxy.com` (canonical), `https://www.thepromptgalaxy.com` (301 to apex), `https://tpg.77.216.249.58.sslip.io` (test domain) |
| TLS | Let's Encrypt via the Coolify proxy (Traefik), auto-renewed |

### Redirects (custom Traefik labels, read-only labels enabled)

- `http://thepromptgalaxy.com/*` goes to `https://thepromptgalaxy.com/*` with a 301, using middleware `het0plxrqlygpnat0zmtnkfu-to-https`.
- `http://www.thepromptgalaxy.com/*` and `https://www.thepromptgalaxy.com/*` go to `https://thepromptgalaxy.com/*` with a 301 in one hop, using middleware `het0plxrqlygpnat0zmtnkfu-www-to-apex`.
- Use only app-specific middleware names. The shared `redirect-to-https` name clashes with Saga's definition and makes Traefik drop it, which returns 503 on http.
- Saving the domains in the Coolify UI regenerates the labels with the shared name. Re-apply the custom labels afterwards.
- Compression uses Coolify's default `gzip-no-media`, which is identical on every app.

## Deploying

- **Manual:** Coolify, then thepromptgalaxy-web, then Deploy. Or `POST /api/v1/deploy?uuid=het0plxrqlygpnat0zmtnkfu`.
- **Auto-deploy:** push to `coolify`. This needs a GitHub webhook on the repo:
  - Payload URL: `http://77.216.249.58:8000/webhooks/source/github/events/manual`
  - Content type: `application/json`, events: push only
  - Secret: the app's GitHub webhook secret (Coolify, then thepromptgalaxy-web, then Webhooks). It is not stored in this repo.
- `master` is the old Vercel production branch. The Dockerfile and the sitemap/robots/llms routes live on `coolify`.

## Environment variables (names only)

| Name | Purpose |
| --- | --- |
| `DATABASE_URI` | Internal URL of thepromptgalaxy-db |
| `PAYLOAD_SECRET` | Signs Payload and customer login tokens. **Regenerated on Dec 13, 2026**, because the stored Vercel value wasn't available. Anyone signed in before then had to sign in again; passwords are unaffected. |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store that holds media. Keep the store until media is moved. |
| `NEXT_OUTPUT` | `standalone` |
| `MEDIA_BASE_URL` | Optional. Base URL for images returned by the API, for example `https://media.thepromptgalaxy.com`. Unset: the site's own `/api/media/file/`. Set it only once that domain serves the files. |
| `MIN_APP_VERSION` | Optional. Oldest mobile app version the API reports as supported. |
| `API_MAINTENANCE` | Optional. `true` makes `/api/v1/meta/` report maintenance. |
| `API_RATE_LIMIT_PER_MINUTE` | Optional. Per-IP limit on `/api/v1`, default 300. |
| `TRUST_CF_CONNECTING_IP` | Optional. Set `true` only once Cloudflare proxies the site, so the rate limit sees real client addresses. |

`SITE_URL` is hard-coded to `https://thepromptgalaxy.com` in `src/lib/siteIndex.ts`.

The build needs no secrets. The Dockerfile sets placeholders for the build stage only.

## Public API (v1)

Read-only, under `/api/v1/`: `meta`, `tools`, `styles`, `categories`, `prompts`, `prompts/{id}`, plus `openapi.json`. Paths end in a slash (the site uses trailing slashes), except `openapi.json`.

**Never break v1.** Only add fields. `pnpm test:api` (run by the Docker build) fails on any removal or retype; after an additive change run `pnpm api:snapshot` and commit the snapshot.

## Schema

Migrations are in `src/migrations/`. Production has not been migrated yet. See `docs/migration-test-runbook.md` before any schema change.

## Database

**Backup** (on the VPS):

```bash
mkdir -p /root/backups
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg -Fc > /root/backups/tpg-$(date +%Y%m%d-%H%M).dump
```

**Restore** (replaces existing objects):

```bash
docker exec -i 6vfbj6mvs9r8lcetozucbvv5 pg_restore -U tpg -d tpg --clean --if-exists < /root/backups/<file>.dump
```

No scheduled backups are configured yet. Add one in Coolify under thepromptgalaxy-db, then Backups.

## Admin

- Payload admin: `https://thepromptgalaxy.com/admin/`. Studio dashboard: `/dashboard/login/`.

## DNS (Network Solutions, ns11/ns12.worldnic.com)

| Host | Type | Value |
| --- | --- | --- |
| `@` | A | 77.216.249.58 |
| `www` | A | 77.216.249.58 |

## Rollback to Vercel

1. At Network Solutions, set the `@` A record back to **216.198.79.1**.
2. Delete the `www` A record and recreate `www` as a **CNAME** to `3c3327676dc5e891.vercel-dns-017.com`.
3. Content changed on the VPS after the switch won't be in the old Neon database.
