# Replacing Payload CMS with a custom CMS

Status: **approved on 2026-12-29**, with every recommendation in section 10. Phases 1 to 5 are done on `feat/custom-cms`; nothing live has changed.
Branch: `feat/custom-cms`, cut from `coolify` at `73c1e40`.

## 1. What is there today

Read from the code and from the live site's public endpoints on 2026-12-29.

| Thing | Count | Notes |
| --- | --- | --- |
| Prompts | 30 published | ids 1–30. Drafts are not publicly visible, so the copy script will report them. |
| Media records | 48 | 144 files in R2: each record is an original plus 400px and 800px copies |
| Categories / styles / tools / content types | 7 / 5 / 5 / 2 | |
| Chains, article bodies, similar prompts, reviewer names | 0 used | The features exist; no data depends on them |
| Customer accounts | unknown | Not public. It was 0 on 2026-12-23. |
| Ad slots, site logo, favicon | off / empty | |

Three findings shape this plan:

1. **A custom admin already exists** at `/dashboard/`: prompt editor, media library, taxonomy, customers, users, settings. It sits on Payload's data layer. We keep the screens and replace what is underneath.
2. **The older `rebuild/custom-cms` branch** has tested pieces worth reusing: password hashing, database sessions, same-origin check, image processing and HTML sanitising. Its public site uses different URLs, so none of that comes across.
3. **The dashboard editor is behind the schema.** It cannot set the reference image or the content rating. Both get added.

## 2. Approach

| Option | What it means | Verdict |
| --- | --- | --- |
| **A. Build alongside, switch once** | New tables next to Payload's, new data layer on a branch, compare old and new output, one cutover with a short edit freeze | **Recommended.** One admin and 30 prompts make a freeze painless. |
| B. Move piece by piece | Admin writes new tables while the public site still reads Payload | Two sources of truth to keep in sync |
| C. New site from scratch | Rewrite public pages and admin | Puts every URL and SEO fix at risk for no gain |

Within A, the new query functions return the **same shapes** the pages already use, so public components barely change. Tidying those types can come after cutover.

### What you give up by leaving Payload

- Version history, and saving a draft on top of a published prompt. In v1 a prompt is either draft or published.
- The automatic REST and GraphQL API (`/api/prompts` and so on). `/api/v1` is unaffected.
- Login hardening maintained by someone else. It becomes our code, so it gets its own security review before cutover.

In return: you own the schema, the build loses Payload's type generation and the CLI that hung on the server, and migrations are plain SQL files you can read.

## 3. Stack

| Part | Choice |
| --- | --- |
| Framework | Next.js 16 as now |
| Database | The existing Postgres 17, through `pg` and Drizzle ORM (stable 0.45.x). Both are already installed as Payload dependencies. |
| Migrations | `drizzle-kit generate` writes SQL files; a small Node script applies them. No schema push anywhere. |
| Images | `sharp` with the same settings as today; uploads to the same R2 bucket with `@aws-sdk/client-s3` (already installed) |
| Validation | `zod`, as the API uses now |
| Rich text | Stored as sanitised HTML. The editor is the dashboard's existing one. |
| Tests | `node:test`, as now, plus database tests against a local Postgres 17 |

Removed at the end: `payload`, the five `@payloadcms/*` packages, `graphql`, `src/payload-types.ts`, `src/collections`, `src/globals`, `src/app/(payload)`.

### Admin sign-in

- Email and password. Cookie `__Host-tpg_admin`: `httpOnly`, `Secure`, `SameSite=Lax`.
- The cookie holds a random token, HMAC-signed with `SESSION_SECRET`. The database stores only its hash, so signing out or changing the password really ends sessions.
- **No password reset needed.** Payload hashes passwords with PBKDF2-SHA256, which the new code can verify. At your first sign-in the password is re-hashed with scrypt.
- Failed-attempt limit and temporary lock; same-origin check on every write; a command-line script to reset a locked-out admin.
- `/admin/` and `/dashboard/` stay out of analytics, indexing and `robots.txt` access.

## 4. Database

New tables live in their own Postgres schema, **`cms`**. Payload's tables stay in `public`, untouched. This avoids name clashes (`prompts`, `media`, `users` exist in both) and makes rollback a redeploy. Drizzle is configured to see only `cms`.

Every existing id is kept, because `/p/{id}/`, `/api/v1/prompts/{id}` and the API filters depend on them. Timestamps keep millisecond precision, `timestamptz(3)`, so existing API cursors stay valid.

| New table | From | Main columns |
| --- | --- | --- |
| `media` | `media` | id, filename (unique), alt, mime_type, size and dimensions, thumbnail and card filename and dimensions |
| `categories` | `subjects` | id, name, slug, description, color_hex, sort_order, icon_media_id |
| `styles` | `art_styles` + two word lists | id, name, slug, color_hex, sort_order, word_guide (jsonb) |
| `tools` | `tools` | id, name, slug, vendor, sort_order, supports_reference_image, supports_chains, active |
| `content_types` | `content_types` | id, name, slug, uses_steps, sort_order |
| `prompts` | `prompts` | id, title, slug (unique), blurb, category_id, style_id, content_type_id, cover_media_id, reference_required, reference_note, reference_media_id, prompt_text, quick_answer, article_heading, article_html, seo_title, seo_description, content_rating, status, published_at, verified_by, last_verified |
| `prompt_tools` | `prompts_tools` | prompt_id, tool_id, fit (great or good), position |
| `prompt_steps` | `prompts_steps` | prompt_id, position, label, note, prompt_text, example_media_id |
| `prompt_examples` | `prompts_example_results` | prompt_id, position, media_id, note |
| `prompt_faqs` | `prompts_faqs` | prompt_id, position, question, answer |
| `prompt_related` | `prompts_rels` | prompt_id, related_prompt_id, position |
| `users`, `user_sessions` | `users` | admin accounts |
| `customers`, `customer_sessions`, `saved_prompts` | `customers`, `customers_rels` | deleting a customer removes all of it |
| `site_settings`, `ad_settings` | same names | |
| `contact_messages` | new | name, email, reason, message, state (new, read, spam), hashed IP |
| `prompt_submissions`, `submission_images` | new | the form's fields, image, state (pending, approved, rejected) |

All tables also have `created_at` and `updated_at` where they do today.

**Chains are not a separate table.** A chain is a prompt whose content type uses steps. It shares the prompt URL pattern, the id space and the API list, so a separate table would break ids and pagination. The admin gets a **Chains** screen that lists and edits them.

## 5. Copying the data

One SQL script, run in a single transaction: `INSERT INTO cms.… SELECT … FROM public.…`.

Payload saves a draft edit only to its versions table, so a draft prompt is copied from its **latest version**, not from the main row.

- It refuses to run if the `cms` tables already hold data.
- It only reads from `public`.
- It resets id sequences to continue after the highest copied id.
- It **stops with a message**, copying nothing, if it finds anything it cannot carry over faithfully: a non-empty article body (needs conversion to HTML), or an unpublished draft edit sitting on top of a published prompt (you choose which version wins).
- **R2 is never written to.** Filenames are copied as they are, and URLs are built from `MEDIA_BASE_URL` plus the filename, so all 144 files keep their addresses.

A verification script then compares, and fails on any difference: row counts per table; every text field, slug, relation and timestamp row by row; and that all 144 media URLs answer 200.

**Testing on real data first.** You take a fresh production dump and copy it to your PC. I restore it into a local Postgres 17, outside the repo, run the migrations, copy and verification, and delete it afterwards. The dump holds your admin password hash and any customer emails, and this repository is public, so it never goes into git.

## 6. What must stay the same, and how we prove it

| Promise | Proof |
| --- | --- |
| URLs, slugs, redirects (`/p/{id}/`, moved-prompt redirect) | Old and new builds run side by side on the same data; every sitemap URL returns the same status |
| SEO and AEO from `f279967` and `73c1e40` | Same comparison for title, description, canonical, robots tag, JSON-LD, headings; `sitemap.xml`, `robots.txt`, `llms.txt` compared as text |
| Layout, including the 50/50 prompt page and sample-face overlay | Side-by-side screenshots, desktop and mobile |
| `/api/v1`, `referenceImage`, cursor pagination | Existing contract tests plus a response-by-response diff of every endpoint and page |
| Flowetra, GTM, consent bar, bot logging | Existing tests; `proxy.ts` and the components do not change |
| Search results | Today's search matches when the title, or the blurb, contains every word, in any order, ignoring case. The new query must do the same. |

The comparison script is built **before** the public pages are switched over, so differences show up as they happen.

## 7. Admin, version 1

At `/admin/`, built from the current dashboard screens. `/dashboard/…` redirects there.

| Screen | Work |
| --- | --- |
| Sign in, change password | New |
| Home | Counts, recent edits, new messages and submissions |
| Prompts | Keep editor; add reference-face picker, content rating, draft preview link, "view live" |
| Chains | Filtered prompt list with the step editor |
| Categories, styles, tools, content types | Re-wire. A slug is locked once a published page uses it. |
| Media | Re-wire upload, search, alt text; block deleting an image in use; never overwrite an existing R2 name |
| Inbox | New: contact messages and prompt submissions; approve turns a submission into a draft prompt |
| Import | New: upload a manifest and images, preview, then apply. Everything arrives as draft. |
| Customers, users, site and ad settings | Re-wire |

Uploads go through a route handler with its own size limit, because server actions stop at 1 MB by default.

### Forms

Today `/contact/` and `/submit/` save and send nothing.

- Protection: hidden honeypot field, minimum fill time, per-IP rate limit, length limits.
- A submitted image must be JPG, PNG or WebP and at most 5 MB. The database enforces both limits.
- Submissions are rate-limited per IP.
- A submitted image is checked and re-encoded, then held **in the database** until you approve it. Only approved images go to R2, so strangers cannot publish files on your media domain.
- Messages appear in the admin inbox. No email is sent: the site has no mail service, and the domain has no mail record yet.
- The privacy policy gets a short section on what these forms store and for how long.

### Bulk import

The admin import screen and a matching authenticated API take the same manifest format as Batch 1, with a preview step. **Batch 2 does not have to wait:** anything imported through Payload before cutover is copied with the rest.

## 8. Phases

Each phase ends with something to check and waits for your approval. Only phases 6 to 8 touch the server.

| Phase | Contents | You get |
| --- | --- | --- |
| 1. Schema and copy | Drizzle schema, SQL migrations, copy and verification scripts, run on your dump | Verification report |
| 2. Public site and API | New queries, API data layer, comparison script, customer accounts | Comparison report showing no unexplained differences |
| 3. Admin | Sign-in, screens, uploads, import | A local address to click through, plus screenshots |
| 4. Forms | Contact, submissions, inbox, privacy text | Working forms locally |
| 5. Remove Payload | Delete packages and code, new Dockerfile | Clean build and all tests |
| 6. Rehearsal on the VPS | A second Coolify app on a test address with a **copy** of the database and its own test bucket or a read-only R2 key (so nothing done there can delete a live image), set to `noindex`, no analytics | Proof it builds and runs on the real server |
| 7. Cutover | Below | New system live |
| 8. Clean-up, two weeks or more later | Drop Payload's tables after a final backup | Separate approval |

### Cutover

1. You stop editing content.
2. Fresh backup, copied off the server.
3. Run the migrator: it creates `cms`, copies and verifies. The running site is unaffected, since it only reads `public`.
4. Add `SESSION_SECRET` in Coolify. `TRUST_CF_CONNECTING_IP` goes on only with Cloudflare's proxy. Full list: [go-live checklist](../../go-live-checklist.md).
5. On your OK, merge to `coolify`. It deploys.
6. Run the live crawl and API checks; you sign in and upload one image.

**Rollback:** redeploy the previous commit. Payload's tables are exactly as they were. Content edited in the new admin after cutover would not appear in the old one, so hold big imports until you are satisfied.

Signed-in customers, if any, have to sign in once more. `PAYLOAD_SECRET` is removed in phase 8, not before, so rollback keeps working.

## 9. Risks

| Risk | Handling |
| --- | --- |
| Data lost or altered in the copy | Read-only source, single transaction, row-by-row verification, rehearsal |
| SEO or layout regression | Old-against-new comparison before cutover |
| API breaks the future app | Contract tests and response diff |
| Locked out of the admin | Existing password works; reset script |
| Weakness in our own sign-in | Security review before cutover; rate limit, revocable sessions |
| Server build behaves differently from local (it has before) | Phase 6 rehearsal |
| Abuse through public forms | Protections above; images held until approved |
| Image overwritten in R2 | Uploads refuse an existing name |

## 10. Decisions for you

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Keep customer accounts and the Save button? Your table list did not include them. | **Keep**, so the design stays intact. If you have no customers and want them gone, it removes three tables and some work. |
| 2 | Chains as prompts with steps, not a separate table? | **Yes** |
| 3 | Admin at `/admin/` from the existing screens, `/dashboard/` redirecting? | **Yes** |
| 4 | Hold submitted images in the database until approved? | **Yes**. The alternative is a second, private R2 bucket that you would create. |
| 5 | Accept losing version history in v1? | **Yes** |
| 6 | Add an optional email field to the submit form, so you can reply? It has none today. | **Yes** |
| 7 | Run the phase 6 rehearsal app? | **Yes** |

To start phase 1 I need your approval, and later in that phase a fresh production dump on your PC.
