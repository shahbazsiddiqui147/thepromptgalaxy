# Migration runbook: baseline + content rating / publishedAt

Run everything in the Coolify host terminal (Servers, `localhost`, Terminal). No password is typed or
written to a file: the connection string is read from the running app's environment.

- Production DB container: `6vfbj6mvs9r8lcetozucbvv5`, database `tpg`, user `tpg`.
- App container name starts with `het0plxrqlygpnat0zmtnkfu`.
- Baseline migration: `20261213_185834_baseline` (describes the schema production already has, so it is
  recorded as applied and never executed there).

**Test run: passed on 2026-12-23** (backup, restore to `tpg_migtest`, migrate, row counts, and a
comparison of 507 schema entries against a database built from the migrations alone: identical).

## Test run (repeat before any later schema change)

1. **Back up** production to the host and check it:

```bash
DB=6vfbj6mvs9r8lcetozucbvv5
mkdir -p /root/backups
F=/root/backups/tpg-pre-migration-$(date +%Y%m%d-%H%M).dump
docker exec $DB pg_dump -U tpg -d tpg -Fc > "$F" && sha256sum "$F" | tee "$F.sha256"
ls -l "$F"; docker exec -i $DB pg_restore --list < "$F" | grep -c 'TABLE DATA'
```

2. **Restore** into a throwaway database (put the real file name in `F`):

```bash
docker exec $DB createdb -U tpg tpg_migtest \
  && docker exec -i $DB pg_restore -U tpg -d tpg_migtest --no-owner --exit-on-error < "$F" && echo RESTORE_OK
```

3. **Build the migrator** from the branch under test:

```bash
cd /root && git clone --branch <branch> --depth 1 https://github.com/shahbazsiddiqui147/thepromptgalaxy.git tpg-migtest \
  && cd tpg-migtest && docker build --target migrator -t tpg-migrator:test .
```

4. **Migrate the copy.** If `payload_migrations` still holds the `dev` row (batch -1, left by Payload's
   development push), replace it with the baseline row first, otherwise `migrate` stops at a prompt and,
   with no terminal, exits without doing anything.

```bash
APP=$(docker ps -qf name=het0plxrqlygpnat0zmtnkfu | head -1)
NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' $DB | head -1)
export DATABASE_URI=$(docker exec $APP printenv DATABASE_URI | sed -E 's#/tpg([?]|$)#/tpg_migtest\1#')
case "$DATABASE_URI" in
  */tpg_migtest|*/tpg_migtest[?]*)
    docker exec $DB psql -U tpg -d tpg_migtest -v ON_ERROR_STOP=1 \
      -c "delete from payload_migrations where batch = -1;" \
      -c "insert into payload_migrations (name, batch) select '20261213_185834_baseline', 1 where not exists (select 1 from payload_migrations where name = '20261213_185834_baseline');" \
    && docker run --rm --network "$NET" -e DATABASE_URI -e PAYLOAD_SECRET=migration-test-only tpg-migrator:test \
    && echo MIGRATE_OK ;;
  *) echo "STOP: target is not tpg_migtest, nothing was changed" ;;
esac
unset DATABASE_URI
```

5. **Compare schemas** with a database built from the migrations alone (create `tpg_fresh`, run the
   migrator against it the same way, without the two `delete`/`insert` statements), then:

```bash
cat > /root/backups/catalog.sql <<'SQL'
select 'column|'||c.relname||'|'||a.attname||'|'||format_type(a.atttypid,a.atttypmod)||'|notnull='||a.attnotnull||'|default='||coalesce(pg_get_expr(d.adbin,d.adrelid),'')
  from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
  left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where n.nspname='public' and c.relkind='r' and a.attnum>0 and not a.attisdropped
union all select 'index|'||indexdef from pg_indexes where schemaname='public'
union all select 'constraint|'||conrelid::regclass||'|'||conname||'|'||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace
union all select 'enum|'||t.typname||'|'||e.enumlabel||'|'||row_number() over (partition by t.typname order by e.enumsortorder) from pg_enum e join pg_type t on t.oid=e.enumtypid;
SQL
for d in tpg_fresh tpg_migtest; do
  docker exec -i $DB psql -U tpg -d $d -At -v ON_ERROR_STOP=1 < /root/backups/catalog.sql | LC_ALL=C sort > /root/backups/catalog-$d.txt
  echo "$d catalog_lines=$(wc -l < /root/backups/catalog-$d.txt)"
done
diff /root/backups/catalog-tpg_fresh.txt /root/backups/catalog-tpg_migtest.txt && echo "SCHEMAS IDENTICAL"
```

6. **Clean up:** `dropdb` both throwaway databases, remove the image and `/root/tpg-migtest`.

## Production (only with the owner's explicit OK)

Order matters: the old code ignores the new columns, the new code fails without them, and a push to
`coolify` deploys immediately. So migrate first, then merge.

**Before the day** (nothing here touches production data):

1. In Cloudflare: create the `tpg-media` bucket, add the custom domain `media.thepromptgalaxy.com`
   (leave `r2.dev` disabled) and create an Object Read & Write token limited to that bucket. Upload a
   test image in the R2 dashboard and check it opens at `https://media.thepromptgalaxy.com/<name>`.

**Rollout:**

2. Fresh backup (step 1 of the test run above) and copy it off the server.
3. Build the branch on the server. The full build runs both test suites, so a failure shows up before
   the database changes:

```bash
cd /root && rm -rf tpg-release \
  && git clone --branch feature/api-v1 --depth 1 https://github.com/shahbazsiddiqui147/thepromptgalaxy.git tpg-release \
  && cd tpg-release && git log -1 --format='commit=%h %s' \
  && docker build -t tpg-trial . \
  && docker build --target migrator -t tpg-migrator:test . \
  && echo BUILD_OK
```

4. In Coolify, add `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and
   `MEDIA_BASE_URL=https://media.thepromptgalaxy.com` as runtime variables (not build variables). All
   five or none, or the app will not start. Keep `BLOB_READ_WRITE_TOKEN` for now. Do not redeploy yet.
5. Migrate production:

```bash
DB=6vfbj6mvs9r8lcetozucbvv5
APP=$(docker ps -qf name=het0plxrqlygpnat0zmtnkfu | head -1)
NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' $DB | head -1)
export DATABASE_URI=$(docker exec $APP printenv DATABASE_URI)
case "$DATABASE_URI" in
  */tpg|*/tpg[?]*)
    docker exec $DB psql -U tpg -d tpg -v ON_ERROR_STOP=1 \
      -c "delete from payload_migrations where batch = -1;" \
      -c "insert into payload_migrations (name, batch) select '20261213_185834_baseline', 1 where not exists (select 1 from payload_migrations where name = '20261213_185834_baseline');" \
    && docker run --rm --network "$NET" -e DATABASE_URI -e PAYLOAD_SECRET=migration-only tpg-migrator:test \
    && echo MIGRATE_OK ;;
  *) echo "STOP: target is not tpg, nothing was changed" ;;
esac
unset DATABASE_URI
```

6. Check that `payload_migrations` lists both migrations and no `dev` row:

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg -c "select name, batch from payload_migrations order by id"
```

7. Push `feature/api-v1` to `coolify` and watch the deploy.
8. Check `/api/v1/meta/`, the home page and admin login. Upload one image in the admin, check its URL
   starts with `https://media.thepromptgalaxy.com/` and opens, then delete it.
9. Once that works, remove `BLOB_READ_WRITE_TOKEN` from Coolify and clean up:
   `docker image rm tpg-trial tpg-migrator:test; rm -rf /root/tpg-release`.

**Rollback:** redeploy the previous commit. The migration only adds columns, which the old code ignores,
so leave the database as it is. Restore the backup only if data itself is damaged, because restoring
discards everything written since.
