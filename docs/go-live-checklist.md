# Go-live checklist: the new CMS

Cutover (phase 7). Nothing here runs without the owner's explicit OK, one step at a time.
Server names and ids are in [HOSTING.md](../HOSTING.md).

## Before

- [ ] Mail to `hello@` and `privacy@thepromptgalaxy.com` arrives (Cloudflare Email Routing). **Nothing
      is deployed until this has passed:** the contact and privacy pages print both addresses.
- [ ] The rehearsal on the server (phase 6) passed, including real images loading.
- [ ] The security review's fixes are in the commit being released. New admin passwords need 12
      characters; existing ones keep working.
- [ ] Content editing has stopped.
- [ ] A fresh database backup exists and is copied off the server.

## Variables in Coolify

- [ ] `SESSION_SECRET`: a new random value, 32 characters or more (`openssl rand -hex 32`), runtime only.
- [ ] `TRUST_CF_CONNECTING_IP`: **leave unset while the DNS records are grey cloud.** Set it to `true`
      in the same sitting that the orange cloud is turned on (with SSL/TLS on Full (strict)), then restart.
      - Proxied but unset: visitors behind one Cloudflare edge share the sign-in and form limits.
      - Set but not proxied: anyone can forge the header and get past those limits.
      - The server's address is public, so it can still be reached around Cloudflare. To close that,
        restrict this app to Cloudflare's address ranges with a Traefik middleware on this app only
        (the server hosts others).
- [ ] `SITE_NOINDEX`: **must not be set** on the live app. It is for the rehearsal copy only, and
      takes the whole site out of search.
- [ ] Keep `PAYLOAD_SECRET` until clean-up (phase 8), so rolling back still works.
- [ ] `MEDIA_BASE_URL` and the four `R2_*` variables stay as they are.

## Cutover

1. Use the image the rehearsal built and tested. Only its database tools are used here; Coolify builds
   the site itself from the release commit. Its tag is the commit it was built from, and nothing that
   goes into the tools may have changed since:

   ```bash
   docker images tpg-release-tools
   ```

   ```bash
   git diff --stat <tag> <release commit> -- Dockerfile package.json pnpm-lock.yaml scripts/cms src/db    # must print nothing
   ```

   If the image is gone (Coolify's cleanup can remove unused images) or that prints anything, run the
   rehearsal's Blocks 0, B and 1 to 4 again, then Block 9.

2. Create the `cms` tables, copy the data and prove the copy. The running site only reads `public`, so
   it is unaffected. Every image is requested from the media domain.

   ```bash
   DB=<database container>; APP=$(docker ps -qf name=<app uuid> | head -1)
   NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' $DB | head -1)
   export DATABASE_URI=$(docker exec $APP printenv DATABASE_URI)
   docker run --rm --network "$NET" -e DATABASE_URI -e MEDIA_BASE_URL=https://media.thepromptgalaxy.com \
     tpg-release-tools:<commit> node cms/cutover.mjs
   unset DATABASE_URI
   ```

   Continue only if it ends with `VERIFY_OK` and `CUTOVER_OK`, and the `media files` line says `ok`.

3. Check the **live** app's health check in Coolify, because the new image is checked with these
   settings: path `/api/health/` (with the slash), port `3000`, host `127.0.0.1`, start period left
   as it is (on 30 December: start period 60, interval 10, timeout 5, retries 6). A host of `localhost` fails the deploy: in the container it is `::1`, and the server
   listens on IPv4 only.

4. On the owner's OK, merge the release branch into `coolify`. It deploys.

## After

- [ ] `/robots.txt` says `Allow: /`, not `Disallow: /` on its own line.
- [ ] Home, a prompt page, `/tool/chatgpt/`, `/api/v1/prompts/` and `/sitemap.xml` answer.
- [ ] Both admin accounts sign in at `/admin/`.
- [ ] One image uploads and loads from the media domain.
- [ ] A message sent from `/contact/` appears in the inbox.

## Rolling back

Redeploy the previous commit. Payload's tables are exactly as they were. Anything edited in the new
admin after cutover is not in the old one, so hold big imports until you are satisfied.
