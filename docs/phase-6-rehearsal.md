# Phase 6: rehearsal on the server

A second copy of the new site, built from `feat/custom-cms`, running on the VPS at
`https://tpg-rehearsal.77.216.249.58.sslip.io` against a **copy** of the database. The live app, its
database and the `coolify` branch are not changed. It takes a test address that needs no DNS record.

## Rules

- Run the blocks in order, as `root` on the server, over SSH. Each one ends with `BLOCK n OK` or
  `BLOCK n FAIL`. **Stop at the first FAIL** and report the whole output. After a FAIL it is always
  safe to run Block 9 (cleanup) and start again from Block 0.
- Step A and Step B are the owner's, not the bot's: they create and enter secrets. No block prints a secret.
- The copy holds the admin accounts' password hashes and is reachable from the internet while it
  exists. Run the cleanup the same day.
- Block 3 has Coolify build the app on the server, which uses memory and CPU for several minutes.
  Pick a quiet hour: other apps run here. It is the only build: nothing is built by hand, and nothing
  on anyone's PC.

## What the rehearsal app gets

Block 2 sets these through the Coolify API, all runtime only.

| Name | Value |
| --- | --- |
| `DATABASE_URI` | The `tpg_rehearsal` database with its own login, made by Block 1 |
| `SESSION_SECRET` | A new random value made by Block 1. Not the one cutover will use |
| `R2_ENDPOINT`, `R2_BUCKET` | Same as the live app (read from it) |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | The **read-only** key from Step A |
| `MEDIA_BASE_URL` | `https://media.thepromptgalaxy.com` |
| `SITE_NOINDEX` | `true` |

Deliberately left unset: `NEXT_PUBLIC_FLOWETRA_SITE_KEY` and `NEXT_PUBLIC_GTM_ID` (no analytics),
`TRUST_CF_CONNECTING_IP` (not behind Cloudflare's proxy), `PAYLOAD_SECRET` (nothing uses it).

## Block 0: tools and checks (changes nothing but its own folder)

```bash
bash <<'BLOCK'
mkdir -p /root/tpg-rehearsal && chmod 700 /root/tpg-rehearsal
cat > /root/tpg-rehearsal/lib.sh <<'LIB'
set -Eeuo pipefail
R_DIR=${R_DIR:-/root/tpg-rehearsal}
R_PROD_APP=${R_PROD_APP:-het0plxrqlygpnat0zmtnkfu}
R_DBC=${R_DBC:-6vfbj6mvs9r8lcetozucbvv5}
R_URL=${R_URL:-https://tpg-rehearsal.77.216.249.58.sslip.io}
R_PROD_URL=${R_PROD_URL:-https://thepromptgalaxy.com}
R_MEDIA=${R_MEDIA:-https://media.thepromptgalaxy.com}
R_COOLIFY=${R_COOLIFY:-http://localhost:8000}
R_REPO=${R_REPO:-https://github.com/shahbazsiddiqui147/thepromptgalaxy.git}
R_BRANCH=${R_BRANCH:-feat/custom-cms}
R_PROJECT=${R_PROJECT:-My first project}
R_NAME=tpg-rehearsal   # the Coolify app
R_DB=tpg_rehearsal     # the database, and the login that owns it

block() { R_BLOCK=$1; trap 'if [ $? -eq 0 ]; then echo "BLOCK $R_BLOCK OK"; else echo "BLOCK $R_BLOCK FAIL"; fi' EXIT; }
fail() { echo "problem: $*" >&2; exit 1; }
# psql in the database container. db_stdin reads SQL from its input; db must not.
db() { docker exec "$R_DBC" psql -U tpg -v ON_ERROR_STOP=1 -At "$@" </dev/null; }
db_stdin() { docker exec -i "$R_DBC" psql -U tpg -v ON_ERROR_STOP=1 -qAt "$@"; }
prod_container() { docker ps -qf "name=$R_PROD_APP" | head -1; }
prod_env() { docker exec "$(prod_container)" printenv "$1" </dev/null; }
reh_container() { docker ps -qf "name=$REH_UUID" | head -1; }
save() { printf '%s=%q\n' "$1" "$2" >> "$R_DIR/state.env"; }
load() { for f in state.env secrets.env; do if [ -f "$R_DIR/$f" ]; then . "$R_DIR/$f"; fi; done; }
# api METHOD PATH [BODY_FILE]: status in R_STATUS, reply in $R_DIR/api.json
api() {
  local body=()
  if [ $# -ge 3 ]; then body=(--data-binary "@$3"); fi
  R_STATUS=$(curl -sS --max-time 60 -o "$R_DIR/api.json" -w '%{http_code}' -X "$1" \
    -H "@$R_DIR/coolify.header" -H 'Accept: application/json' -H 'Content-Type: application/json' \
    "${body[@]}" "$R_COOLIFY/api/v1$2")
}
# json EXPRESSION: evaluates it with the last reply as d
json() { python3 -c "import json; d=json.load(open('$R_DIR/api.json')); print($1)"; }
http() { curl -s -o /dev/null --max-time 30 -w '%{http_code}' "$1"; }
LIB
. /root/tpg-rehearsal/lib.sh; block 0
for c in docker git curl python3 openssl; do command -v "$c" >/dev/null || fail "$c is not installed"; done
[ -n "$(prod_container)" ] || fail "the live app's container was not found"
[ "$(db -d tpg -c 'select 1')" = 1 ] || fail "cannot query the live database"
for v in DATABASE_URI R2_ENDPOINT R2_BUCKET; do prod_env $v >/dev/null || fail "$v is not set on the live app"; done
[ -z "$(db -d postgres -c "select 1 from pg_database where datname='$R_DB'")" ] || fail "$R_DB already exists: run Block 9 first"
free_kb=$(df -Pk / | awk 'NR==2 {print $4}'); echo "free disk: $((free_kb / 1024 / 1024)) GB"
[ "$free_kb" -ge 8000000 ] || fail "less than 8 GB of disk free"
mem_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo); echo "free memory: $((mem_kb / 1024 / 1024)) GB"
[ "$mem_kb" -ge 3000000 ] || fail "less than 3 GB of memory free for the build"
git ls-remote --exit-code "$R_REPO" "refs/heads/$R_BRANCH" | awk '{print "branch commit: " substr($1,1,7)}'
[ "$(http "$R_PROD_URL/")" = 200 ] || fail "the live site does not answer 200"
BLOCK
```

## Step A (owner): create two keys

1. **Cloudflare** → R2 → Manage API tokens → create a token named `tpg-rehearsal`, permission
   **Object Read only**, limited to the bucket `tpg-media`, expiring in a few days. Keep the Access
   Key ID and Secret Access Key on screen for Step B.
2. **Coolify** → Keys & Tokens → API tokens → create a token named `tpg-rehearsal` with **read, write,
   deploy** permissions (and **delete**, if it is listed), expiring in 7 days. If Coolify says the API
   is disabled, enable it under Settings → Advanced, and switch it back off after the cleanup if it was off.

## Step B (owner): enter them on the server

Run this yourself in an interactive SSH window. The three prompts are hidden.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; block B
{ read -rsp 'Coolify API token: ' T; echo
  read -rsp 'R2 read-only Access Key ID: ' K; echo
  read -rsp 'R2 read-only Secret Access Key: ' S; echo; } </dev/tty
[ -n "$T" ] && [ -n "$K" ] && [ -n "$S" ] || fail "one of the values was empty"
printf '%s=%q\n' R2_ACCESS_KEY_ID "$K" R2_SECRET_ACCESS_KEY "$S" > "$R_DIR/secrets.env"
printf 'Authorization: Bearer %s\n' "$T" > "$R_DIR/coolify.header"
chmod 600 "$R_DIR/secrets.env" "$R_DIR/coolify.header"
api GET /version
[ "$R_STATUS" = 200 ] || fail "Coolify answered $R_STATUS. 401: wrong token. 403: API disabled or your address not allowed"
echo "Coolify $(cat "$R_DIR/api.json")"
BLOCK
```

## Block 1: copy the database

Reads the live database (`pg_dump`), restores it into a new one owned by a new login that cannot read
the live data.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 1
[ -z "$(db -d postgres -c "select 1 from pg_database where datname='$R_DB'")" ] || fail "$R_DB already exists: run Block 9 first"
docker exec "$R_DBC" pg_dump -U tpg -d tpg -Fc </dev/null > "$R_DIR/copy.dump"
echo "tables with data in the copy: $(docker exec -i "$R_DBC" pg_restore --list < "$R_DIR/copy.dump" | grep -c 'TABLE DATA')"
password=$(openssl rand -hex 24)
db_stdin -d postgres <<SQL
CREATE ROLE $R_DB LOGIN PASSWORD '$password';
CREATE DATABASE $R_DB OWNER $R_DB;
SQL
docker exec -i "$R_DBC" pg_restore -U tpg -d "$R_DB" --no-owner --no-privileges --role="$R_DB" --exit-on-error < "$R_DIR/copy.dump"
rm -f "$R_DIR/copy.dump"
# The new login reads its own copy, and must not be able to read the live tables.
as_rehearsal() { docker exec "$R_DBC" psql -U "$R_DB" -d "$1" -Atc 'select count(*) from public.users' </dev/null; }
echo "admin accounts in the copy: $(as_rehearsal "$R_DB")"
if as_rehearsal tpg >/dev/null 2>&1; then fail "the rehearsal login can read the live database"; fi
echo "the rehearsal login cannot read the live database"
uri=$(prod_env DATABASE_URI | R_PASSWORD="$password" R_DB="$R_DB" python3 -c '
import os, sys
from urllib.parse import urlsplit, urlunsplit
u = urlsplit(sys.stdin.read().strip())
netloc = os.environ["R_DB"] + ":" + os.environ["R_PASSWORD"] + "@" + u.netloc.rsplit("@", 1)[-1]
print(urlunsplit((u.scheme, netloc, "/" + os.environ["R_DB"], u.query, "")))')
: > "$R_DIR/state.env"; chmod 600 "$R_DIR/state.env"
save REH_DATABASE_URI "$uri"
save REH_SESSION_SECRET "$(openssl rand -hex 32)"
BLOCK
```

## Block 2: create the rehearsal app

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 2
api GET /applications; [ "$R_STATUS" = 200 ] || fail "listing apps answered $R_STATUS"
[ "$(json "sum(a.get('name') == '$R_NAME' for a in d)")" = 0 ] || fail "an app called $R_NAME exists: run Block 9 first"
api GET /projects; [ "$R_STATUS" = 200 ] || fail "listing projects answered $R_STATUS"
project=$(json "next((p['uuid'] for p in d if p['name'] == '$R_PROJECT'), '')")
[ -n "$project" ] || fail "no project called '$R_PROJECT'"
api GET /servers; [ "$R_STATUS" = 200 ] || fail "listing servers answered $R_STATUS"
[ "$(json "len(d)")" = 1 ] || fail "expected exactly one server"
server=$(json "d[0]['uuid']")
# The same start period as the live app, so the copy is checked the way the release will be.
api GET "/applications/$R_PROD_APP"; [ "$R_STATUS" = 200 ] || fail "reading the live app answered $R_STATUS"
start=$(json "d.get('health_check_start_period') or ''")
if [ -n "$start" ]; then from="as on the live app"; else start=60; from="the live app reports none"; fi
echo "health check: host 127.0.0.1, start period ${start}s ($from)"

P="$project" S="$server" REPO="${R_REPO%.git}" BRANCH="$R_BRANCH" NAME="$R_NAME" URL="$R_URL" START="$start" python3 -c '
import json, os
e = os.environ
print(json.dumps({"project_uuid": e["P"], "server_uuid": e["S"], "environment_name": "production",
  "git_repository": e["REPO"], "git_branch": e["BRANCH"], "build_pack": "dockerfile", "ports_exposes": "3000",
  "name": e["NAME"], "domains": e["URL"], "instant_deploy": False, "limits_memory": "1g",
  "health_check_enabled": True, "health_check_path": "/api/health/", "health_check_port": "3000",
  # Never localhost, the Coolify default: in the container that is ::1, and the server listens on IPv4 only.
  "health_check_host": "127.0.0.1", "health_check_start_period": int(e["START"])}))' > "$R_DIR/body.json"
api POST /applications/public "$R_DIR/body.json"
[ "$R_STATUS" = 201 ] || fail "creating the app answered $R_STATUS: $(cat "$R_DIR/api.json")"
app=$(json "d['uuid']"); save REH_UUID "$app"; echo "app created: $app"

# The value goes through the environment and a private file, never the command line.
set_env() {
  local extra
  for extra in '"is_buildtime": False,' ''; do
    K="$1" V="$2" python3 -c "import json, os; print(json.dumps({'key': os.environ['K'], 'value': os.environ['V'], $extra 'is_literal': True, 'is_preview': False}))" > "$R_DIR/body.json"
    api POST "/applications/$app/envs" "$R_DIR/body.json"
    if [ "$R_STATUS" = 201 ]; then
      [ -n "$extra" ] || echo "note: $1 was saved without the runtime-only setting; untick Build time for it in Coolify"
      echo "set $1"; return 0
    fi
  done
  fail "setting $1 answered $R_STATUS"
}
set_env DATABASE_URI "$REH_DATABASE_URI"
set_env SESSION_SECRET "$REH_SESSION_SECRET"
set_env R2_ENDPOINT "$(prod_env R2_ENDPOINT)"
set_env R2_BUCKET "$(prod_env R2_BUCKET)"
set_env R2_ACCESS_KEY_ID "$R2_ACCESS_KEY_ID"
set_env R2_SECRET_ACCESS_KEY "$R2_SECRET_ACCESS_KEY"
set_env MEDIA_BASE_URL "$R_MEDIA"
set_env SITE_NOINDEX true
rm -f "$R_DIR/body.json"
BLOCK
```

## Block 3: Coolify builds and deploys it

Waits up to 20 minutes. The build fails on its own if the database tools cannot run in the image.
Pages that read the database will not work yet: Block 4 creates the tables.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 3
api POST "/deploy?uuid=$REH_UUID"
if [ "$R_STATUS" = 405 ]; then api GET "/deploy?uuid=$REH_UUID"; fi
[ "$R_STATUS" = 200 ] || fail "starting the deploy answered $R_STATUS: $(cat "$R_DIR/api.json")"
deployment=$(json "d['deployments'][0]['deployment_uuid']"); echo "deployment: $deployment"
state=
for i in $(seq 1 120); do
  sleep "${R_POLL:-10}"
  api GET "/deployments/$deployment"
  now=$(json "d.get('status', '')")
  [ "$now" = "$state" ] || echo "status: $now"
  state=$now
  case "$state" in finished) exit 0 ;; failed | cancelled*) break ;; esac
done
python3 - "$R_DIR/api.json" <<'PY' || true
import json, sys
lines = json.loads(json.load(open(sys.argv[1])).get("logs") or "[]")
for line in [l for l in lines if not l.get("hidden")][-40:]:
    print(line.get("output", ""))
PY
fail "the deployment ended as '$state'. Its full log is in Coolify under $R_NAME"
BLOCK
```

## Block 4: run the go-live copy and verification on the copy

Runs inside the rehearsal app's container, with the tools that are part of the image. Then keeps that
image under the name `tpg-release-tools`, so go-live can run exactly what was tested here.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 4
app=$(reh_container); [ -n "$app" ] || fail "the rehearsal app's container is not running"
case "$(docker exec "$app" printenv DATABASE_URI </dev/null)" in */"$R_DB" | */"$R_DB"\?*) ;; *) fail "the app does not point at $R_DB" ;; esac
docker exec "$app" node cms/cutover.mjs </dev/null 2>&1 | tee "$R_DIR/cutover.log"
grep -q '^CUTOVER_OK' "$R_DIR/cutover.log" || fail "the copy or its verification did not pass"
grep -Eq '^ok +media files' "$R_DIR/cutover.log" || fail "not every image answered on $R_MEDIA"
[ -z "$(db -d tpg -c "select 1 from information_schema.schemata where schema_name='cms'")" ] || fail "the live database has a cms schema"
echo "the live database is unchanged"
image=$(docker inspect -f '{{.Config.Image}}' "$app")
docker tag "$image" "tpg-release-tools:${image##*:}"
echo "kept for go-live: tpg-release-tools:${image##*:}"
BLOCK
```

## Block 5: prove the R2 key is read-only

Reads one existing image's details, then asks to delete a name that does not exist. A read-only key
must be refused (403), so nothing in the bucket can change either way.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 5
app=$(reh_container); [ -n "$app" ] || fail "the rehearsal app's container is not running"
file=$(db -d "$R_DB" -c 'select filename from cms.media order by id limit 1')
docker exec -e FILE="$file" "$app" node -e '
const { S3Client, HeadObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3")
const e = process.env
const s3 = new S3Client({ endpoint: e.R2_ENDPOINT, region: "auto", forcePathStyle: true,
  credentials: { accessKeyId: e.R2_ACCESS_KEY_ID, secretAccessKey: e.R2_SECRET_ACCESS_KEY } })
const status = (sent) => sent.then((r) => r.$metadata.httpStatusCode, (x) => x.$metadata?.httpStatusCode ?? x.message)
;(async () => {
  const read = await status(s3.send(new HeadObjectCommand({ Bucket: e.R2_BUCKET, Key: e.FILE })))
  const remove = await status(s3.send(new DeleteObjectCommand({ Bucket: e.R2_BUCKET, Key: "rehearsal-no-such-file-" + Date.now() })))
  console.log("read=" + read + " (want 200)  delete=" + remove + " (want 403)")
  process.exit(read === 200 && remove === 403 ? 0 : 1)
})()' </dev/null
BLOCK
```

## Block 6: check the running copy

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 6
for i in $(seq 1 36); do [ "$(http "$R_URL/api/health/" || true)" = 200 ] && break; sleep 5; done
[ "$(http "$R_URL/api/health/")" = 200 ] || fail "$R_URL does not answer (a certificate can take a few minutes: run this block again)"
curl -s -D "$R_DIR/head.txt" -o "$R_DIR/home.html" --max-time 30 "$R_URL/"
grep -qi '^x-robots-tag: *noindex' "$R_DIR/head.txt" || fail "the copy is not marked noindex"
curl -s --max-time 30 "$R_URL/robots.txt" > "$R_DIR/robots.txt"
if ! grep -qx 'Disallow: /' "$R_DIR/robots.txt" || grep -q '^Allow:' "$R_DIR/robots.txt"; then fail "robots.txt does not keep crawlers off the whole copy"; fi
for header in strict-transport-security x-content-type-options x-frame-options referrer-policy content-security-policy; do
  grep -qi "^$header:" "$R_DIR/head.txt" || fail "no $header header"
done
grep -i '^content-security-policy:' "$R_DIR/head.txt" | grep -qF "$R_MEDIA" || fail "the security policy does not allow images from $R_MEDIA"
if grep -Eq 'googletagmanager|flowetra\.com' "$R_DIR/home.html"; then fail "analytics is loading on the copy"; fi
for path in / /tool/chatgpt/ /style/ /contact/ /submit/ /privacy/ /api/v1/meta/ /sitemap.xml /admin/login/; do
  code=$(http "$R_URL$path"); echo "$code $path"; [ "$code" = 200 ] || fail "$path answered $code"
done
in_db=$(db -d "$R_DB" -c "select count(*) from cms.prompts where status='published' and content_rating='general'")
in_api=$(python3 - "$R_URL" <<'PY'
import json, sys, urllib.parse, urllib.request
total, cursor = 0, None
while True:
    url = sys.argv[1] + "/api/v1/prompts/?limit=50" + ("&cursor=" + urllib.parse.quote(cursor) if cursor else "")
    page = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tpg-rehearsal"}), timeout=30))
    total, cursor = total + len(page["data"]), page["nextCursor"]
    if not cursor:
        break
print(total)
PY
)
echo "published prompts: $in_db in the database, $in_api from the API"
[ "$in_db" = "$in_api" ] && [ "$in_api" -gt 0 ] || fail "the API does not list every published prompt"
[ "$(http "$R_PROD_URL/")" = 200 ] || fail "the live site does not answer 200"
BLOCK
```

## Block 7: real images load

Opens every prompt's page on the copy, then downloads every image named by those pages and by the API.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 7
python3 - "$R_URL" "$R_MEDIA" <<'PY'
import html, json, re, sys, urllib.parse, urllib.request

site, media = sys.argv[1], sys.argv[2].rstrip("/") + "/"

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tpg-rehearsal"}), timeout=30) as r:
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

bad = []
for url in pages:
    for source in re.findall(r'<img[^>]+?\ssrc="([^"]+)"', get(url)[1].decode()):
        images.add(urllib.parse.urljoin(url, html.unescape(source)))

total = 0
for url in sorted(images):
    if not url.startswith(media):
        bad.append(url + "  (not on the media domain)")
        continue
    try:
        kind, body = get(url)
        real = body[:4] == b"RIFF" and body[8:12] == b"WEBP" or body[:8] == b"\x89PNG\r\n\x1a\n" or body[:3] == b"\xff\xd8\xff"
        if not (kind.startswith("image/") and real):
            bad.append(url + "  (not an image: " + kind + ")")
        total += len(body)
    except Exception as error:
        bad.append(url + "  (" + str(error) + ")")

print("pages opened: %d, images downloaded: %d, %.1f MB, problems: %d" % (len(pages), len(images), total / 1e6, len(bad)))
for line in bad[:20]:
    print("  " + line)
sys.exit(1 if bad or not images else 0)
PY
BLOCK
```

## Block 8: the form limit works behind the server's proxy

Sends six contact messages, each pretending to come from a different address. The sixth must be
refused: the proxy has to pass the real address on and ignore the pretended one.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 8
db -d "$R_DB" -c 'delete from cms.contact_messages' >/dev/null
post() {
  curl -s -o /dev/null --max-time 30 -w '%{http_code}' -H "Origin: $1" -H "X-Forwarded-For: 203.0.113.$2" -H "CF-Connecting-IP: 198.51.100.$2" \
    --data "name=Rehearsal&email=rehearsal%40example.test&reason=General&message=limit+test+$2&elapsed=5000" "$R_URL/api/forms/contact/"
}
code=$(post https://elsewhere.example 0); echo "from another site: $code"; [ "$code" = 403 ] || fail "a cross-site post was not refused"
for i in 1 2 3 4 5 6; do
  code=$(post "$R_URL" $i); echo "message $i: $code"
  if [ $i -le 5 ]; then [ "$code" = 200 ] || fail "message $i should have been accepted"
  else [ "$code" = 400 ] || fail "the sixth message got through: forged addresses are being believed"; fi
done
BLOCK
```

## Owner's checks in the browser

On `https://tpg-rehearsal.77.216.249.58.sslip.io`, after Block 8:

- [ ] From your phone (mobile data), send one message from `/contact/`. **It must be accepted.** If it
      is refused, the app sees every visitor as the same address: report that.
- [ ] Sign in at `/admin/` with each admin account. Your current passwords still work. Sign out again.
- [ ] A wrong password takes about a second and is refused.
- [ ] Create a visitor account at `/register/`, save a prompt, sign out.
- [ ] Media shows the images. A prompt page looks right, with its reference thumbnail.
- [ ] Send a prompt with an image from `/submit/`. It appears under Submissions with its picture.
- [ ] Uploading an image in Media **fails** with "Something went wrong". That is the read-only key
      doing its job. Approving a submission fails the same way, for the same reason.
- [ ] Edit a prompt's title and see the page change. This changes only the copy.

## Block 9: remove everything

Safe to run at any point, and again if it fails. It leaves one thing: the image tagged
`tpg-release-tools`, which holds no secrets and is used at go-live.

```bash
bash <<'BLOCK'
. /root/tpg-rehearsal/lib.sh; load; block 9
if [ -f "$R_DIR/coolify.header" ]; then
  api GET /applications; [ "$R_STATUS" = 200 ] || fail "listing apps answered $R_STATUS: delete $R_NAME in Coolify, then run this again"
  for app in $(json "' '.join(a['uuid'] for a in d if a.get('name') == '$R_NAME')"); do
    [ "$app" != "$R_PROD_APP" ] || fail "refusing to delete the live app"
    api DELETE "/applications/$app?delete_configurations=true&delete_volumes=true&docker_cleanup=false&delete_connected_networks=false"
    [ "$R_STATUS" = 200 ] || fail "deleting the app answered $R_STATUS: delete $R_NAME in Coolify, then run this again"
    for i in $(seq 1 30); do [ -z "$(docker ps -aqf "name=$app")" ] && break; sleep "${R_POLL:-5}"; done
    [ -z "$(docker ps -aqf "name=$app")" ] || fail "the app's container is still there"
    for image in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E "^${app}[:_]" || true); do docker rmi "$image" >/dev/null || true; done
    echo "app $app removed"
  done
else
  echo "no Coolify token was entered, so no app was created"
fi
db -d postgres -c "DROP DATABASE IF EXISTS $R_DB WITH (FORCE)" >/dev/null
db -d postgres -c "DROP ROLE IF EXISTS $R_DB" >/dev/null
[ -z "$(db -d postgres -c "select 1 from pg_database where datname='$R_DB' union all select 1 from pg_roles where rolname='$R_DB'")" ] || fail "the database or login is still there"
echo "database and login removed"
[ "$(http "$R_PROD_URL/")" = 200 ] || fail "the live site does not answer 200"
rm -rf "$R_DIR"
echo "removed $R_DIR (keys, copy of the code, logs). Live site: 200"
BLOCK
```

Then (owner): delete the `tpg-rehearsal` token in Cloudflare R2 and in Coolify, and switch the Coolify
API back off if you turned it on for this.

## What to report

The output of every block (no block prints a secret), and the browser checks that passed or failed.
