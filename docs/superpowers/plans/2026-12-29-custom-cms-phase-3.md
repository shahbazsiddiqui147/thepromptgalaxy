# Custom CMS, phase 3: the new admin

Spec: `../specs/2026-12-29-custom-cms-design.md`, sections 3 and 7. Executed inline, test first.

**Goal:** everything the owner does in the Payload admin and the old `/dashboard/` works at `/admin/`
on the `cms` tables. Nothing is deployed.

## Added by the owner at approval (2026-12-29)

- Both admin accounts carry over; thepromptgalaxy@gmail.com is the main login.
- Failed sign-ins are rate-limited and the account locks briefly (no reset emails). A safe
  command-line password reset that works on the server.
- Uploads go to the same R2 bucket (`tpg-media`, `media.thepromptgalaxy.com`) with the same sizes and
  file naming as now.
- Import bulk-adds Batch 2 as drafts, with images and reference faces.
- Article HTML is sanitised before saving.
- The rehearsal (phase 6) checks that real images load from `media.thepromptgalaxy.com`.

## Files

| File | Holds |
| --- | --- |
| `src/lib/auth/lockout.ts` | One atomic lockout, used by admin and visitor sign-in |
| `src/lib/admin/{auth,cookie,session,origin,errors}.ts` | Sign-in, per-address limit, signed cookie, sessions, same-origin check |
| `src/lib/media/{names,process,store,library}.ts` | Payload-compatible naming and sizes, R2 or local folder, library |
| `src/lib/admin/{prompts,taxonomy,people,settings,sanitize,import}.ts` | Data rules. No Next imports, so tests can call them |
| `src/lib/admin/actions/*.ts` | Server actions: check the session, call the data rules, revalidate |
| `src/app/(admin)/**` | Screens, moved from `(dashboard)`; upload and import route handlers |
| `src/components/dashboard/**` | Existing components, re-wired |
| `scripts/admin-password.mjs` | Password reset; copied into the production image |

Removed: `src/app/(payload)` (its `/admin` collides with ours), `src/app/(dashboard)`,
`src/lib/dashboard`, `htmlToLexical.ts`. Payload's packages and collections go in phase 5.

## Rules

- Sign-in: 5 wrong passwords lock the account for 10 minutes; 20 failures from one address in 15
  minutes are refused. The message never says which part was wrong or whether the account exists.
- Session: ends after 2 idle hours or 12 hours in total. Cookie `__Host-tpg_admin` (plain name outside
  production), `token.hmac` with `SESSION_SECRET`; the database holds only the token's hash.
  Changing a password ends that account's other sessions.
- Every write checks the session and the origin (server actions do the origin check themselves).
- Slugs: a prompt's locks at first publish. A category, style, tool or content type's locks while a
  published prompt uses it.
- A published prompt cannot be saved into an incomplete state. "Save" keeps it published.
- Images: same processing as `src/collections/Media.ts`; a name already in the database or bucket is
  never written again; an image in use cannot be deleted. SVG is refused.
- Import: preview first; prompts arrive as drafts; nothing existing is overwritten, except that a
  never-published draft without images receives them.

## Tasks

- [x] Sign-in: lockout, admin auth and sessions, cookie, origin check, reset script
- [x] Images: names and sizes checked against Payload's own output, store, library
- [x] Data rules: sanitiser, prompts, taxonomy, people, settings, counts
- [x] Import: plan and apply
- [x] Screens, actions, route handlers, `/dashboard/` redirects, draft preview, chains
- [x] All suites, type check, build, public site unchanged, click through in a browser
- [x] Reset script inside the production image
- [x] Commit, push `feat/custom-cms`, report with screenshots

## Found during the click-through

- **A save could stay on "Saving…" although it had worked.** A server action that redirects without
  revalidating anything left Next 16.2's router stuck, about half the time, on the two admin-account
  actions. Both now call `revalidatePath('/admin', 'layout')`: 16 of 16 saves completed. Give any new
  redirecting action a revalidation (or a cookie change).
- React 19 resets a form after every submit, which would discard typed values when a save is refused.
  The forms cancel the reset.
- Enter in a one-line box would have saved a prompt, live if published. The editor ignores it.
- One image in ten differs from Payload's thumbnail by 2 bytes (at most 4 levels in a pixel). Names,
  sizes and types match for all ten inputs.
