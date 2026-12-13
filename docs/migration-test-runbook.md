# Migration test run (backup, restore to a test DB, apply)

Goal: prove the baseline and `add_content_rating_and_published_at` migrations work on a copy of the
production data before they touch production. Nothing here changes production. Run every step on the
VPS (Coolify host). No secret is written to a file: type the database password at the prompt.

Names used below (from `HOSTING.md`, not secrets):

- Production DB container: `6vfbj6mvs9r8lcetozucbvv5`, database `tpg`, user `tpg`, PostgreSQL 17.
- Test database (new, same server, nothing points at it): `tpg_migtest`.
- Fresh database for the schema comparison (new): `tpg_fresh`.
- Baseline migration name: `20261213_185834_baseline`.

## 1. Back up production

```bash
mkdir -p /root/backups
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg -Fc > /root/backups/tpg-pre-migration-$(date +%Y%m%d-%H%M).dump
ls -l /root/backups/tpg-pre-migration-*.dump
docker exec -i 6vfbj6mvs9r8lcetozucbvv5 pg_restore --list < /root/backups/tpg-pre-migration-*.dump | head -20
```

The dump must be non-empty and `--list` must print table entries. Also copy it off the server (scp to
your PC) so the only backup is not on the machine being changed.

## 2. Restore into the test database

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 createdb -U tpg tpg_migtest
docker exec -i 6vfbj6mvs9r8lcetozucbvv5 pg_restore -U tpg -d tpg_migtest --no-owner < /root/backups/tpg-pre-migration-*.dump
```

## 3. Look before changing anything (paste these results back)

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "select id, name, batch from payload_migrations order by id;"
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "select _status, count(*) from prompts group by 1;"
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg_migtest --schema-only --no-owner > /root/backups/schema-before.sql
```

Expected: `payload_migrations` holds one row named `dev` with `batch = -1` (Payload's development push
leaves it). That row matters: with it present `payload migrate` stops at an interactive prompt, and
without a terminal it exits silently without doing anything.

## 4. Build the migrator from the feature branch

```bash
git clone --branch feature/api-v1 --depth 1 https://github.com/shahbazsiddiqui147/thepromptgalaxy.git /root/tpg-migtest
cd /root/tpg-migtest
docker build --target migrator -t tpg-migrator:test .
```

The migrator image sets `NODE_ENV=production`, so Payload cannot push the schema on connect.

## 5. Record the baseline as already applied, then run the new migration on the test DB

The production tables already exist, so the baseline must not be executed. Record it as applied and
remove the `dev` marker:

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "delete from payload_migrations where batch = -1; insert into payload_migrations (name, batch) values ('20261213_185834_baseline', 1);"
```

Run the migration (the URL is entered at the prompt and only lives in this shell). Use the Docker network
that the database container is on (`docker inspect 6vfbj6mvs9r8lcetozucbvv5 --format '{{json .NetworkSettings.Networks}}'`):

```bash
read -rs -p "tpg password: " PGPW; echo
docker run --rm --network <db-network> \
  -e DATABASE_URI="postgresql://tpg:${PGPW}@6vfbj6mvs9r8lcetozucbvv5:5432/tpg_migtest" \
  -e PAYLOAD_SECRET="migration-test-only-not-the-real-secret" \
  tpg-migrator:test
unset PGPW
```

Expected log: `Migrating: 20261213_185847_add_content_rating_and_published_at`, then `Migrated: ...`, no errors.
(`PAYLOAD_SECRET` is only needed to start the CLI, so a throwaway value is fine here. Do not use the real one.)

## 6. Verify (paste these results back)

```bash
# New columns exist, every existing prompt reads "general", published ones got a publish date.
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "select content_rating, count(*) from prompts group by 1;"
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "select _status, count(*) filter (where published_at is null) as missing_published_at, count(*) from prompts group by 1;"
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -c "select id, name, batch from payload_migrations order by id;"

# Row counts must match production for the content tables.
for t in prompts subjects art_styles tools content_types media customers; do
  a=$(docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg -Atc "select count(*) from $t")
  b=$(docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d tpg_migtest -Atc "select count(*) from $t")
  echo "$t prod=$a test=$b"
done
```

## 7. Does the baseline describe the real production schema? (the important check)

Build a database from the migrations alone and compare it with the migrated copy of production. If the
two schemas match, the baseline is a faithful description of production.

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 createdb -U tpg tpg_fresh
read -rs -p "tpg password: " PGPW; echo
docker run --rm --network <db-network> \
  -e DATABASE_URI="postgresql://tpg:${PGPW}@6vfbj6mvs9r8lcetozucbvv5:5432/tpg_fresh" \
  -e PAYLOAD_SECRET="migration-test-only-not-the-real-secret" \
  tpg-migrator:test
unset PGPW
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg_fresh   --schema-only --no-owner > /root/backups/schema-fresh.sql
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg_migtest --schema-only --no-owner > /root/backups/schema-migrated.sql
diff /root/backups/schema-fresh.sql /root/backups/schema-migrated.sql && echo "SCHEMAS IDENTICAL"
```

Any difference means production had drifted from the code (for example a column added by an older
version). Send the diff back; the baseline gets corrected before production is touched.

## 8. Optional smoke test of the new code on the test DB

Run the app image built from this branch against `tpg_migtest` on a temporary port and request
`/api/health/` and `/api/prompts?limit=1`. It must start and return data. Stop and remove it afterwards.

## 9. Clean up the test databases

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 dropdb -U tpg tpg_migtest
docker exec 6vfbj6mvs9r8lcetozucbvv5 dropdb -U tpg tpg_fresh
rm -rf /root/tpg-migtest
```

## 10. Production (only after the results above are reviewed and approved)

Same as step 5 against database `tpg`, after a fresh backup: delete the `dev` row, insert the baseline
row, run the migrator. Then deploy the code that reads the new columns. Roll back with the backup from
step 1 (`pg_restore --clean --if-exists`) or the `down` migration of the second file.
