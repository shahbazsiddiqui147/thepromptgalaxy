# Custom CMS, phase 2: public site and API

Approved 2026-12-29. Branch `feat/custom-cms` only: nothing goes to `coolify`, nothing changes on the server.
Spec: `../specs/2026-12-29-custom-cms-design.md`. Executed inline.

**Goal:** the public pages, `/api/v1`, the sitemap, `llms.txt` and customer accounts read and write the `cms`
tables, and look and behave exactly as before.

**Out of scope:** admin screens (phase 3), forms (phase 4), removing Payload (phase 5). Payload's admin keeps
writing to the old tables, so its edits stop showing on the site on this branch.

## Files

| File | Job |
| --- | --- |
| `src/db/client.ts` | One lazy connection pool and Drizzle handle |
| `src/lib/content/types.ts` | The record shapes pages and the API consume |
| `src/lib/content/prompts.ts` | Load full prompts for a `where` clause |
| `src/lib/queries.ts` | Same function names as before, on the new tables |
| `src/lib/api/v1/{data,mappers}.ts` | The API on the new tables; the contract does not change |
| `src/lib/accounts.ts` | Sign-up, sign-in with lockout, sessions, saved prompts |
| `src/lib/customer{Auth,Actions}.ts`, `api/me` | Use `accounts.ts` |
| `src/app/(site)/**`, `promptView.ts`, `mediaUrl.ts` | Read the new record shapes |
| `tests/cms/{content,accounts}.test.ts` | Behaviour against a real database |
| `tests/cms/compare/*`, `scripts/cms/compare.ts` | Old build against new build |

## Tasks

- [x] Failing tests for the queries, then `client.ts`, `types.ts`, `prompts.ts`, `queries.ts`
- [x] Failing tests for accounts, then `accounts.ts`
- [x] API data layer and mappers; `test:api` stays green with the snapshot untouched
- [x] Pages, card model, `/p/[id]`, `/api/me`
- [x] Comparison: seed Payload with edge cases and the 30 Batch 1 prompts, copy, run both builds, diff every
      page and API call, explain or fix every difference
- [x] Sign up, save, sign out and sign in again in a browser against the new build
- [x] All suites, type check, build; commit and push the branch; report

## Behaviour that must be preserved

- Payload adds `created_at DESC` as a tiebreaker to every sort.
- Search: the title contains every space-separated word, or the blurb does; case-insensitive.
- Accounts: five failed sign-ins lock for 10 minutes; a session lasts 2 hours; cookie `customer_session`.
- The site shows every published prompt; only the API filters by content rating.

## Result, 2026-12-29

Old build (`63d0d13`) against new, same data (40 prompts, including the 30 from Batch 1, plus drafts, chains,
empty categories, an inactive tool, ads, a favicon and two visitor accounts): 578 checks (340 pages, 3 text
files, 223 API calls, 12 signed-in), one difference. `/p/99999999999/` returned 500 before and returns 404 now.
The comparison does not exercise what runs in the browser: sign-up, sign-in, sign-out, Save and the browse
filters were clicked through on the new build.
