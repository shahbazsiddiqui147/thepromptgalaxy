# Hosting: thepromptgalaxy.com

thepromptgalaxy.com (Next.js 16, with its own admin and database layer) runs on the Contabo VPS (Coolify v4) at **77.216.249.58**. It moved from Vercel on Dec 13, 2026.

## Where it runs

| Item | Value |
| --- | --- |
| Coolify project / environment | My first project / production |
| App | `thepromptgalaxy-web`, uuid `het0plxrqlygpnat0zmtnkfu` |
| Repo / branch | `shahbazsiddiqui147/thepromptgalaxy` (public), branch **`coolify`** |
| Build | Dockerfile build pack (Node 22 alpine, pnpm, Next standalone), port 3000, health check `/api/health/` (the trailing slash matters) on host `127.0.0.1`, not `localhost` |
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
| `SESSION_SECRET` | Signs the admin's sign-in cookie and scrambles the addresses kept for form limits. 32 random characters or more. |
| `R2_ENDPOINT` | S3 API endpoint of the R2 account, `https://<account-id>.r2.cloudflarestorage.com` (no bucket name at the end). |
| `R2_BUCKET` | `tpg-media` |
| `R2_ACCESS_KEY_ID` | R2 API token, Object Read & Write, limited to that bucket. |
| `R2_SECRET_ACCESS_KEY` | Secret of the same token. |
| `NEXT_OUTPUT` | `standalone` |
| `MEDIA_BASE_URL` | `https://media.thepromptgalaxy.com`, the custom domain of the R2 bucket. Required with the `R2_*` variables. |
| `SITE_NOINDEX` | Only for a rehearsal copy: `true` sends `noindex, nofollow` on every public page and makes `robots.txt` disallow everything. Never set it on the live app. |
| `MIN_APP_VERSION` | Optional. Oldest mobile app version the API reports as supported. |
| `API_MAINTENANCE` | Optional. `true` makes `/api/v1/meta/` report maintenance. |
| `API_RATE_LIMIT_PER_MINUTE` | Optional. Per-IP limit on `/api/v1`, default 300. |
| `TRUST_CF_CONNECTING_IP` | Set `true` only once Cloudflare proxies the site, so the API, sign-in and form limits see real visitor addresses. While it does not, leave it unset: the header could be forged. |

`SITE_URL` is hard-coded to `https://thepromptgalaxy.com` in `src/lib/siteIndex.ts`.

The build needs no secrets and no database. `PAYLOAD_SECRET` is unused by this code; keep it in Coolify until Payload's tables are dropped, so rolling back still works.

## Media

Images are stored in the Cloudflare R2 bucket `tpg-media` and served straight from `media.thepromptgalaxy.com`; they never pass through this server. The app refuses to start with only some of the variables set. Without any of them, uploads go to the container's disk and are lost on the next deploy. Leave the bucket's `r2.dev` address disabled.

## Public API (v1)

Read-only, under `/api/v1/`: `meta`, `tools`, `styles`, `categories`, `prompts`, `prompts/{id}`, plus `openapi.json`. Paths end in a slash (the site uses trailing slashes), except `openapi.json`.

**Never break v1.** Only add fields. `pnpm test:api` (run by the Docker build) fails on any removal or retype; after an additive change run `pnpm api:snapshot` and commit the snapshot.

## Schema

The app's tables are in the Postgres schema `cms`, defined in `src/db/schema.ts`. After a change, run `pnpm cms:generate`, commit the SQL in `src/db/migrations/`, back up, then apply it with `node cms/migrate.mjs` in a container of the new image (`DATABASE_URI` set) before that image goes live.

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

- `https://thepromptgalaxy.com/admin/` (`/dashboard/` redirects there).
- Locked out: in the app container run `node scripts/admin-password.mjs` to list the accounts, then again with an email address to set a new password.

## Security

- Fixed headers (HSTS, nosniff, frame and referrer rules) are in `next.config.ts`; the content
  security policy is in `src/lib/security/csp.ts`. **A new tag in Google Tag Manager that loads from
  another company is blocked until its address is added there.**
- Limits: 5 sign-ups an hour per address; contact messages stop at 500 unread; sign-in refusals all
  take one second.
- Failed database queries are logged with their code and query text, never the values.

## Email

`hello@` and `privacy@thepromptgalaxy.com` are forwarded by Cloudflare Email Routing. The site sends no email; contact messages and prompt submissions are read in the admin inbox.

## DNS (Cloudflare, randy/ulla.ns.cloudflare.com)

| Host | Type | Value |
| --- | --- | --- |
| `@` | A | 77.216.249.58 |
| `www` | A | 77.216.249.58 |

Both records are DNS only (grey cloud). Before turning on the proxy, set SSL/TLS to Full (strict). The domain is registered at Network Solutions.

## Rollback to Vercel

1. In Cloudflare DNS, set the `@` A record back to **216.198.79.1**.
2. Delete the `www` A record and recreate `www` as a **CNAME** to `3c3327676dc5e891.vercel-dns-017.com`.
3. Content changed on the VPS after the switch won't be in the old Neon database, and images uploaded to R2 won't be on the old site.
