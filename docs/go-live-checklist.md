# Phase 7: cutover to the new CMS

For review. **Nothing here runs without the owner's explicit OK.** Server names and ids are in
[HOSTING.md](../HOSTING.md).

| What | Value |
| --- | --- |
| Release commit | `0a5cb3e` (passed the rehearsal, Block 6 included) |
| Live now, and the rollback target | `73c1e40` |
| Database tools image | `tpg-release-tools`, built from `37d32d8` |

The tools image stays valid: between `37d32d8` and `0a5cb3e` nothing changed in `Dockerfile`,
`package.json`, `pnpm-lock.yaml`, `scripts/cms` or `src/db`, so Block 4 was not needed again. Only its
database tools are used. Coolify builds the site itself from the release commit.

The release is exactly `0a5cb3e`. Anything after it on `feat/custom-cms`, this plan included, is
documentation only.

## How it goes

| # | Step | Who | Changes on the server |
| --- | --- | --- | --- |
| C0 | Checks; hold and save the rollback and tools images | bot | nothing on the live site: an image tag, two stopped containers, two files |
| C1 | Content freeze, then backup and a record of what the site serves now | owner, bot | a backup file |
| C2 | Set `SESSION_SECRET` | bot | one new variable; no restart |
| C3 | The go-live copy, into new `cms` tables | bot | new tables the running site does not read |
| C4 | Check the copy again, then merge: `0a5cb3e` to `coolify` | bot, then Claude on the owner's OK | **the new site deploys** |
| C5 | Automatic checks of the live site | bot | none |
| C6 | Browser checks | owner | a test image and a test message |

The old site keeps serving until Coolify finds the new container healthy.

**Rules.** Run the blocks as `root` on the server, over SSH. Each ends with `BLOCK n OK` or
`BLOCK n FAIL`. Stop at the first FAIL and report the output. No block prints a secret.

**Content freeze** (from C1 until C6 passes): no editing in the admin and no signing in to the old
`/admin/`. Anything written to the old tables after the copy is not in the new site.

## C0: checks

The bot first writes its Coolify token, from its vault, to `/root/tpg-cutover/coolify.header` as one
line, `Authorization: Bearer <token>`, mode 600. Then:

```bash
bash <<'BLOCK'
mkdir -p /root/tpg-cutover /root/backups && chmod 700 /root/tpg-cutover
cat > /root/tpg-cutover/lib.sh <<'LIB'
set -Eeuo pipefail
R_DIR=${R_DIR:-/root/tpg-cutover}
R_BACKUPS=${R_BACKUPS:-/root/backups}
R_APP=${R_APP:-het0plxrqlygpnat0zmtnkfu}
R_DBC=${R_DBC:-6vfbj6mvs9r8lcetozucbvv5}
R_SITE=${R_SITE:-https://thepromptgalaxy.com}
R_MEDIA=${R_MEDIA:-https://media.thepromptgalaxy.com}
R_COOLIFY=${R_COOLIFY:-http://localhost:8000}
R_REPO=${R_REPO:-https://github.com/shahbazsiddiqui147/thepromptgalaxy.git}
R_OLD=73c1e40
R_NEW=0a5cb3e

block() { R_BLOCK=$1; trap 'if [ $? -eq 0 ]; then echo "BLOCK $R_BLOCK OK"; else echo "BLOCK $R_BLOCK FAIL"; fi' EXIT; }
fail() { echo "problem: $*" >&2; exit 1; }
db() { docker exec "$R_DBC" psql -U tpg -v ON_ERROR_STOP=1 -At "$@" </dev/null; }
app() { docker ps -qf "name=$R_APP" | head -1; }
app_env() { docker exec "$(app)" printenv "$1" </dev/null; }
tools_image() { docker images --format '{{.Repository}}:{{.Tag}}' tpg-release-tools | grep ':37d32d8' | head -1; }
# A one-off container of the tools image, on the database's network, with the live app's database address.
tools() { docker run --rm --network "$R_NET" -e DATABASE_URI -e MEDIA_BASE_URL="$R_MEDIA" "$(tools_image)" "$@" </dev/null; }
coolify() { curl -sS --max-time 60 -H "@$R_DIR/coolify.header" -H 'Accept: application/json' -H 'Content-Type: application/json' -X "$1" "$R_COOLIFY/api/v1$2" "${@:3}"; }
http() { curl -s -o /dev/null --max-time 30 -w '%{http_code}' "$1"; }
# The new site sends a content security policy; the old one does not.
headers() { curl -s -D - -o /dev/null --max-time 30 "$R_SITE/"; }
new_build() { local h; h=$(headers) || return 1; grep -qi '^content-security-policy:' <<<"$h"; }
has_cms() { [ -n "$(db -d tpg -c "select 1 from information_schema.schemata where schema_name='cms'")" ]; }
LIB

cat > /root/tpg-cutover/snapshot.py <<'PY'
# snapshot.py <site> <file>: everything the API and the sitemap serve.  snapshot.py compare <a> <b>
import json, re, sys, urllib.parse, urllib.request

if sys.argv[1] == "compare":
    a, b = (json.load(open(f)) for f in sys.argv[2:4])
    differing = sorted(k for k in set(a) | set(b) if a.get(k) != b.get(k))
    print("entries: %d before, %d after, %d different" % (len(a), len(b), len(differing)))
    for key in differing[:20]:
        print("  differs: " + key)
    sys.exit(1 if differing else 0)

site = sys.argv[1]

def get(path):
    with urllib.request.urlopen(urllib.request.Request(site + path, headers={"User-Agent": "tpg-cutover"}), timeout=30) as r:
        return r.read().decode()

rows, cursor = [], None
while True:
    page = json.loads(get("/api/v1/prompts/?limit=50" + ("&cursor=" + urllib.parse.quote(cursor) if cursor else "")))
    rows += page["data"]
    cursor = page["nextCursor"]
    if not cursor:
        break
snap = {p: json.loads(get(p)) for p in ("/api/v1/meta/", "/api/v1/tools/", "/api/v1/styles/", "/api/v1/categories/")}
snap["prompt list"] = rows
for row in rows:
    snap["prompt %s" % row["id"]] = json.loads(get("/api/v1/prompts/%s/" % row["id"]))
snap["sitemap addresses"] = sorted(re.findall(r"<loc>([^<]+)</loc>", get("/sitemap.xml")))
json.dump(snap, open(sys.argv[2], "w"), sort_keys=True)
print("recorded %d prompts and %d sitemap addresses" % (len(rows), len(snap["sitemap addresses"])))
PY

cat > /root/tpg-cutover/images.py <<'PY'
# images.py <site> <media>: opens every prompt page and downloads every image named there or by the API.
import html, json, re, sys, urllib.parse, urllib.request

site, media = sys.argv[1], sys.argv[2].rstrip("/") + "/"

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tpg-cutover"}), timeout=30) as r:
        return r.headers.get("content-type", ""), r.read()

images, pages, cursor = set(), [site + "/"], None
while True:
    page = json.loads(get(site + "/api/v1/prompts/?limit=50" + ("&cursor=" + urllib.parse.quote(cursor) if cursor else ""))[1])
    for prompt in page["data"]:
        pages.append(site + urllib.parse.urlsplit(prompt["webUrl"]).path)
        for picture in (prompt.get("cover"), prompt.get("referenceImage")):
            if picture:
                images.update(s["url"] for s in (picture, picture.get("thumbnail"), picture.get("card")) if s)
    cursor = page["nextCursor"]
    if not cursor:
        break

for url in pages:
    for source in re.findall(r'<img[^>]+?\ssrc="([^"]+)"', get(url)[1].decode()):
        images.add(urllib.parse.urljoin(url, html.unescape(source)))

bad = []
for url in sorted(images):
    if not url.startswith(media):
        bad.append(url + "  (not on the media domain)")
        continue
    try:
        kind, body = get(url)
        real = body[:4] == b"RIFF" and body[8:12] == b"WEBP" or body[:8] == b"\x89PNG\r\n\x1a\n" or body[:3] == b"\xff\xd8\xff"
        if not (kind.startswith("image/") and real):
            bad.append(url + "  (not an image: " + kind + ")")
    except Exception as error:
        bad.append(url + "  (" + str(error) + ")")

print("pages opened: %d, images downloaded: %d, problems: %d" % (len(pages), len(images), len(bad)))
for line in bad[:20]:
    print("  " + line)
sys.exit(1 if bad or not images else 0)
PY

. /root/tpg-cutover/lib.sh; block C0
[ -s "$R_DIR/coolify.header" ] || fail "write the Coolify token to $R_DIR/coolify.header first"
chmod 600 "$R_DIR/coolify.header"
[ "$(http "$R_SITE/")" = 200 ] || fail "the live site does not answer 200"
if new_build; then fail "the new site is already live"; fi
live=$(git ls-remote "$R_REPO" refs/heads/coolify | cut -c1-7)
[ "$live" = "$R_OLD" ] || fail "coolify is at $live, not $R_OLD: the plan needs updating"
if has_cms; then fail "the live database already has a cms schema"; fi

coolify GET "/applications/$R_APP" | python3 -c '
import json, sys
a = json.load(sys.stdin)
names = ["git_branch", "git_commit_sha", "dockerfile_target_build", "start_command", "pre_deployment_command",
         "post_deployment_command", "health_check_host", "health_check_port", "health_check_path", "health_check_start_period"]
for n in names:
    print("  %s = %s" % (n, a.get(n)))
wrong = []
if a.get("git_branch") != "coolify": wrong.append("branch is not coolify")
if a.get("git_commit_sha") not in (None, "", "HEAD"): wrong.append("a commit is pinned")
if a.get("dockerfile_target_build") not in (None, "", "runner"): wrong.append("a build target is set")
for n in ("start_command", "pre_deployment_command", "post_deployment_command"):
    if a.get(n): wrong.append(n + " is set")
if a.get("health_check_host") != "127.0.0.1": wrong.append("health check host is not 127.0.0.1")
if a.get("health_check_path") != "/api/health/": wrong.append("health check path is not /api/health/")
if wrong: sys.exit("problem: " + "; ".join(wrong))
'
coolify GET "/applications/$R_APP/envs" | python3 -c '
import json, sys
names = {e["key"] for e in json.load(sys.stdin) if not e.get("is_preview")}
print("  variables: " + ", ".join(sorted(names)))
needed = {"DATABASE_URI", "R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "MEDIA_BASE_URL",
          "PAYLOAD_SECRET", "NEXT_PUBLIC_FLOWETRA_SITE_KEY", "NEXT_PUBLIC_GTM_ID"}
wrong = ["missing " + n for n in sorted(needed - names)]
wrong += [n + " must not be set" for n in ("SITE_NOINDEX", "TRUST_CF_CONNECTING_IP") if n in names]
if wrong: sys.exit("problem: " + "; ".join(wrong))
'

[ -n "$(tools_image)" ] || fail "the tools image is gone: run rehearsal Blocks 0, B and 1 to 4 again, then 9"
echo "tools image: $(tools_image)"
docker save "$(tools_image)" | gzip > "$R_BACKUPS/tpg-release-tools-37d32d8.tar.gz"
echo "saved a copy, in case a cleanup removes it (bring it back with: docker load -i <file>)"

export DATABASE_URI=$(app_env DATABASE_URI)
: > "$R_DIR/state.env"
for net in $(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$R_DBC"); do
  R_NET=$net
  if tools node -e 'const c = new (require("pg").Client)({ connectionString: process.env.DATABASE_URI }); c.connect().then(() => c.query("select 1")).then(() => c.end()).catch(() => process.exit(1))' >/dev/null 2>&1; then
    printf 'R_NET=%q\n' "$net" >> "$R_DIR/state.env"; break
  fi
done
grep -q '^R_NET=' "$R_DIR/state.env" || fail "the tools image cannot reach the database"
echo "the tools image reaches the database"

echo "accounts now: $(db -d tpg -c 'select count(*) from public.users') admin, $(db -d tpg -c 'select count(*) from public.customers') visitor"
rollback=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep "^$R_APP:$R_OLD" || true)
[ -n "$rollback" ] || fail "the image of $R_OLD is not on the server: there would be no quick rollback"
docker tag "$rollback" "tpg-rollback:$R_OLD"
printf 'R_ROLLBACK=%q\n' "$rollback" >> "$R_DIR/state.env"
# A tag alone does not stop Coolify's cleanup, which deletes unused images that belong to no app. A
# stopped container does: Docker will not delete an image a container uses. The label keeps the cleanup
# from removing the container itself.
hold() { docker container inspect "$1" >/dev/null 2>&1 || docker create --name "$1" --network none --label coolify.managed=false "$2" >/dev/null; }
hold tpg-hold-rollback "tpg-rollback:$R_OLD"
hold tpg-hold-tools "$(tools_image)"
docker save "tpg-rollback:$R_OLD" | gzip > "$R_BACKUPS/tpg-rollback-$R_OLD.tar.gz"
echo "rollback image: tagged tpg-rollback:$R_OLD, held and saved"
BLOCK
```

If the visitor count is not 0, say so before going on: a visitor who saves or signs up between C3 and
C4 would lose that change.

## C1: freeze, backup, record

The owner confirms the content freeze. Then:

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; block C1
stamp=$(date +%Y%m%d-%H%M); dump="$R_BACKUPS/tpg-pre-cutover-$stamp.dump"
docker exec "$R_DBC" pg_dump -U tpg -d tpg -Fc </dev/null > "$dump"
chmod 600 "$dump"; sha256sum "$dump" | tee "$dump.sha256"
[ -z "$(db -d postgres -c "select 1 from pg_database where datname='tpg_restore_test'")" ] || fail "tpg_restore_test exists: check it, then drop it"
db -d postgres -c 'CREATE DATABASE tpg_restore_test' >/dev/null
docker exec -i "$R_DBC" pg_restore -U tpg -d tpg_restore_test --exit-on-error < "$dump"
for table in users prompts media; do
  live=$(db -d tpg -c "select count(*) from public.$table"); restored=$(db -d tpg_restore_test -c "select count(*) from public.$table")
  echo "$table: $live live, $restored restored"; [ "$live" = "$restored" ] || fail "the backup does not match"
done
db -d postgres -c 'DROP DATABASE tpg_restore_test' >/dev/null
python3 "$R_DIR/snapshot.py" "$R_SITE" "$R_DIR/before.json"
BLOCK
```

Copy the dump and its `.sha256` off the server and check the sum there before going on.

## C2: `SESSION_SECRET`

A new random value, made on the server and sent straight to Coolify as a runtime-only variable. It is
never shown. The running site ignores it until the next deploy. If one is already set, it is kept.

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; block C2
count() { coolify GET "/applications/$R_APP/envs" | python3 -c 'import json, sys; print(sum(e["key"] == "SESSION_SECRET" and not e.get("is_preview") for e in json.load(sys.stdin)))'; }
if [ "$(count)" = 0 ]; then
  status=$(V=$(openssl rand -hex 32) python3 -c 'import json, os; print(json.dumps({"key": "SESSION_SECRET", "value": os.environ["V"], "is_buildtime": False, "is_literal": True, "is_preview": False}))' \
    | coolify POST "/applications/$R_APP/envs" --data-binary @- -o /dev/null -w '%{http_code}')
  [ "$status" = 201 ] || fail "setting it answered $status: add it in Coolify by hand (openssl rand -hex 32, runtime only, literal)"
else
  echo "already set: left as it is"
fi
[ "$(count)" -ge 1 ] || fail "SESSION_SECRET is not there"
echo "SESSION_SECRET is set"
BLOCK
```

## C3: the go-live copy

Creates the `cms` tables in the live database, copies the content into them in one transaction and
compares every row. The running site does not read these tables.

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; . /root/tpg-cutover/state.env; block C3
if has_cms; then fail "a cms schema already exists: see 'Stopping before the merge'"; fi
export DATABASE_URI=$(app_env DATABASE_URI)
tools node cms/cutover.mjs 2>&1 | tee "$R_DIR/cutover.log"
grep -q '^CUTOVER_OK' "$R_DIR/cutover.log" || fail "the copy or its verification did not pass"
grep -Eq '^ok +media files' "$R_DIR/cutover.log" || fail "not every image answered on $R_MEDIA"
[ "$(http "$R_SITE/")" = 200 ] || fail "the live site does not answer 200"
BLOCK
```

## C4: check the copy again, then merge

Run just before the merge, to prove nothing changed since C3:

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; . /root/tpg-cutover/state.env; block C4
export DATABASE_URI=$(app_env DATABASE_URI)
tools node cms/verify.mjs | tee "$R_DIR/verify.log"
grep -q '^VERIFY_OK' "$R_DIR/verify.log" || fail "the old and new tables differ: stop"
[ "$(git ls-remote "$R_REPO" refs/heads/coolify | cut -c1-7)" = "$R_OLD" ] || fail "coolify moved: stop"
BLOCK
```

`DIFFERS` means something was written to the old tables after C3. Drop `cms` (see "Stopping before
the merge") and run C3 again.

**Merge.** Only on the owner's explicit OK, Claude runs this from the PC. It is a fast-forward:

```powershell
git push origin 0a5cb3e:coolify
```

Coolify builds and deploys (about 5 minutes; the rehearsal build took 4). If no deployment starts
within a minute, press **Deploy** on `thepromptgalaxy-web`. Do not edit its domains: saving them
rewrites the custom redirect labels (HOSTING.md).

If the deployment fails, the old container keeps serving. Go to "Rolling back", step R2, so that
`coolify` matches what is running.

## C5: checks of the live site

Waits up to 15 minutes for the new site, then checks it.

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; block C5
for i in $(seq 1 90); do if new_build; then break; fi; sleep "${R_POLL:-10}"; done
new_build || fail "the new site is not live after 15 minutes: check the deployment in Coolify"
head=$(headers)
if grep -qi '^x-robots-tag:.*noindex' <<<"$head"; then fail "the live site says noindex"; fi
for h in strict-transport-security x-content-type-options x-frame-options referrer-policy content-security-policy; do
  grep -qi "^$h:" <<<"$head" || fail "no $h header"
done
curl -s --max-time 30 "$R_SITE/robots.txt" > "$R_DIR/robots.txt"
if grep -qx 'Disallow: /' "$R_DIR/robots.txt" || ! grep -qx 'Allow: /' "$R_DIR/robots.txt"; then fail "robots.txt is wrong"; fi
for path in / /tool/chatgpt/ /style/ /about/ /contact/ /submit/ /privacy/ /llms.txt /robots.txt /sitemap.xml /api/v1/meta/ /admin/login/; do
  code=$(http "$R_SITE$path"); echo "$code $path"; [ "$code" = 200 ] || fail "$path answered $code"
done
python3 "$R_DIR/snapshot.py" "$R_SITE" "$R_DIR/after.json"
python3 "$R_DIR/snapshot.py" compare "$R_DIR/before.json" "$R_DIR/after.json" || fail "the API or the sitemap changed"
python3 "$R_DIR/images.py" "$R_SITE" "$R_MEDIA" || fail "not every image loads"
errors=$(docker logs --since 15m "$(app)" 2>&1 | grep -ciE 'error' || true)
echo "error lines in the new container's log: $errors"
[ "$errors" = 0 ] || docker logs --since 15m "$(app)" 2>&1 | grep -iE 'error' | tail -15
BLOCK
```

The health check does not touch the database, so a "healthy" deployment alone proves little: this
block is the real test.

## C6: browser checks (owner)

The rehearsal could not test these: it had a read-only image key and no analytics.

- [ ] Both admin accounts sign in at `/admin/` (new passwords need 12 characters; existing ones work).
- [ ] **Media:** upload one image. It appears, loads from `media.thepromptgalaxy.com`, and deletes.
- [ ] Send one message from `/contact/`. It shows in the admin inbox. Delete it.
- [ ] A prompt page: copy button, reference thumbnail, images.
- [ ] Accept the cookie bar with the browser console open: no "Content Security Policy" errors. The
      visit shows in Flowetra and in GA4's realtime report.

**Analytics blocked by the new security policy is fixed forward, not rolled back.** If the console shows
"Content Security Policy" errors for GTM, GA4 or Flowetra, send the whole error lines. Claude adds the
addresses to `src/lib/security/csp.ts`, tests it, and pushes to `coolify` on the owner's OK. Roll back
only if pages or the admin are broken.

Then lift the content freeze and delete `/root/tpg-cutover/coolify.header`. Keep the rest of
`/root/tpg-cutover`, the backups, both `tpg-hold-` containers and `PAYLOAD_SECRET` until phase 8.

Later, with the orange cloud (SSL/TLS on Full (strict)): set `TRUST_CF_CONNECTING_IP=true` in the
same sitting and restart. Never before: anyone could then forge the header and pass the form limits.

## Rolling back

Roll back if C5 fails and the cause is not clear and fixed within 15 minutes, or if neither admin can
sign in. A blocked analytics tool is not a reason by itself (see C6). The old tables are never written
by this plan, so the old site comes back as it was at C3.

### Stopping before the merge

Nothing live has changed. Remove the new tables, so that a later attempt copies afresh. This block
refuses if the running container is the release, or if the site answers like the new one.

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; block DROP
[ "$(http "$R_SITE/")" = 200 ] || fail "the live site does not answer 200: nothing was dropped"
image=$(docker inspect -f '{{.Config.Image}}' "$(app)")
case "$image" in *"$R_NEW"*) fail "the release is running: it uses these tables" ;; esac
if new_build; then fail "the new site is live: it uses these tables"; fi
db -d tpg -c 'DROP SCHEMA IF EXISTS cms CASCADE' >/dev/null
if has_cms; then fail "cms is still there"; fi
[ "$(http "$R_SITE/")" = 200 ] || fail "the live site does not answer 200"
BLOCK
```

### R1: put the old container back (no build)

First make sure the image still has the name Coolify knows it by:

```bash
bash <<'BLOCK'
. /root/tpg-cutover/lib.sh; . /root/tpg-cutover/state.env; block R1
docker tag "tpg-rollback:$R_OLD" "$R_ROLLBACK"
echo "tagged $R_ROLLBACK"
BLOCK
```

Then in Coolify: `thepromptgalaxy-web`, the **Rollback** tab, and roll back to the image tagged
`73c1e40`. This has not been tried on this server. If the image is gone altogether, `docker load -i
/root/backups/tpg-rollback-73c1e40.tar.gz` and run the block again. If Coolify will not do it, skip to R2.

### R2: make `coolify` match (always, after R1 or instead of it)

A new commit holding exactly the old code, pushed normally, with no force. Claude runs it from the PC
on the owner's OK. Coolify then builds it (about 5 minutes). Without this, the next deploy would ship
the new code again.

```powershell
git fetch origin
```

```powershell
$restore = git commit-tree "73c1e40^{tree}" -p origin/coolify -m "rollback: restore 73c1e40"
```

```powershell
git push origin "${restore}:coolify"
```

Check: the home page answers 200 with no `content-security-policy` header, a prompt page shows its
images, and the old `/admin/` signs in.

### R3: keep what was entered in the new admin

Edits, messages, submissions and visitor accounts made after cutover exist only in `cms`. The old site
does not show them. **Before** dropping `cms` for a retry, save them:

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 pg_dump -U tpg -d tpg -n cms -Fc > /root/backups/tpg-cms-after-rollback.dump
```

A retry then runs "Stopping before the merge", C3, C4, and releases with a new commit on top of
`coolify`: `git commit-tree "<release>^{tree}" -p origin/coolify -m "release: <release> again"`.

### R4: only if the old tables themselves are damaged

Restore the C1 backup into a **new** database, leaving the damaged one for inspection. Replace `STAMP`
with the date and time in that backup's name.

```bash
docker exec 6vfbj6mvs9r8lcetozucbvv5 psql -U tpg -d postgres -c 'CREATE DATABASE tpg_restored'
```

```bash
docker exec -i 6vfbj6mvs9r8lcetozucbvv5 pg_restore -U tpg -d tpg_restored --exit-on-error < /root/backups/tpg-pre-cutover-STAMP.dump
```

Then, in Coolify, change the database name at the end of `DATABASE_URI` from `/tpg` to
`/tpg_restored` and redeploy.
