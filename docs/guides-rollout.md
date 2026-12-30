# Releasing the guides feature

Ships `feat/guides`, which also carries the canonical-slash test and the social cards. It adds
five tables (`authors`, `guides`, `guide_blocks`, `guide_faqs`, `guide_related`) and changes no
existing one.

The public site treats missing guide tables as "no guides", so it keeps working between the
deploy and the migration. The admin's Guides and Authors screens, and deleting media or prompts,
fail until the migration has run, so run it straight after the deploy.

## 1. Back up (server)

```bash
f=/root/backups/tpg-pre-guides-$(date +%Y%m%d-%H%M).dump
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg -Fc > "$f" && chmod 600 "$f" \
  && sha256sum "$f" | tee "$f.sha256" \
  && docker exec -i 6vfbj6mvs9r8lcetozucbvv5 pg_restore -l < "$f" | grep -c 'TABLE DATA' \
  && echo BACKUP_OK || echo BACKUP_FAILED
```

## 2. Deploy

Push `feat/guides` to `coolify` (only with the owner's OK). Wait for Coolify to report the
deployment finished.

## 3. Migrate (server)

```bash
APP=$(docker ps -qf name=het0plxrqlygpnat0zmtnkfu | head -1)
docker exec "$APP" node cms/migrate.mjs \
  && docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg -tAc "select count(*) from information_schema.tables where table_schema='cms' and table_name ~ '^(authors|guide)'"
```

Expected: `MIGRATE_OK`, then `5`.

## 4. Check

```bash
for p in / /guides/ /sitemap.xml /llms.txt; do echo "$p $(curl -s -o /dev/null -w '%{http_code}' "https://thepromptgalaxy.com$p")"; done
curl -s https://thepromptgalaxy.com/guides/ | grep -o '<meta name="robots"[^>]*>'
```

Expected: `200` four times, and `noindex` on `/guides/` until the first guide is published.

Then sign in at `/admin/`, open **Authors**, add the author and bio, and open **Guides**.

## Rollback

Redeploy the previous commit in Coolify. It ignores the new tables, so the database needs no
change. The backup from step 1 is only needed if the data itself is damaged.
