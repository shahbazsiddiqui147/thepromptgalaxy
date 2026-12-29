# Custom CMS, phase 4: forms and inbox

Spec: `../specs/2026-12-29-custom-cms-design.md`. Executed inline. Nothing is deployed.

**Goal:** the contact and submit forms store what visitors send, the new admin has an inbox for it,
and no page promises a reply or a review time.

No schema change: `contact_messages`, `prompt_submissions` and `submission_images` have been in
`0000_cms_tables.sql` since phase 1.

## Added by the owner at approval (2026-12-29)

- Failed sign-ins count per IP address plus account, so a stranger cannot lock the owner out.
- Forms: honeypot, per-IP rate limit, length limits, 5 MB JPG/PNG/WebP cap. Unread count in the admin.
- Contact and submit descriptions promise no replies or reviews.
- The preview server and test database stay running until the owner is done testing.

## Files

| File | Holds |
| --- | --- |
| `src/lib/auth/{address,attempts}.ts` | One key per visitor address; in-memory limits and sign-in lock |
| `src/lib/forms/{fields,guard,contact,submissions}.ts` | Form rules. No Next imports, so tests can call them |
| `src/lib/forms/route.ts`, `src/app/(site)/api/forms/*` | Same-origin, post limit, body cap, error messages |
| `src/components/site/{ContactForm,SubmitForm,Honeypot,useFormPost}` | The two forms |
| `src/lib/admin/inbox.ts`, `actions/inbox.ts` | Inbox rules and actions |
| `src/app/(admin)/admin/(app)/{messages,submissions}` | Screens |
| `src/app/(admin)/admin/api/submission-image/[id]` | A held image, signed-in admins only |

## Rules

- Sign-in: 5 wrong passwords lock that address out of that account for 10 minutes; 20 failures from
  one address in 15 minutes are refused. An IPv6 `/64` counts as one address. Kept in memory: a
  restart clears it, and a password reset lifts it. Changing a password keeps its per-account limit.
- Forms: 5 stored per address per hour each (checked under a database lock), 30 posts per address per
  10 minutes, at least 3 seconds to fill, at most 200 submissions waiting.
- The stored address is an HMAC with `SESSION_SECRET`, cleared once a day old when new posts or inbox
  visits arrive.
- A submitted image is judged by its content, re-encoded to WebP (metadata dropped) and held in the
  database. Approving uploads it to the media store and makes a draft; turning down deletes it.
- An example image is required to submit. The email address on the submit form is optional.

## Tasks

- [x] Per-address sign-in lock (`tests/cms/admin-auth.test.ts`, `accounts.test.ts`)
- [x] Form and inbox rules, test first (`tests/cms/forms.test.ts`)
- [x] Endpoints and both forms
- [x] Inbox screens, unread counts in the menu, on the phone menu button and on Home
- [x] Page, privacy and search descriptions
- [x] Click-through on a throwaway copy of the preview data

## To do at cutover

The full list is in [the go-live checklist](../../go-live-checklist.md).

- `SESSION_SECRET` (32 characters or more) in Coolify.
- When Cloudflare's proxy is turned on, set `TRUST_CF_CONNECTING_IP=true`, or every visitor behind one
  Cloudflare edge shares a limit.
- `hello@` and `privacy@` were removed for want of mail records, then put back when the owner set up
  Cloudflare Email Routing. Do not deploy before the forwarding test has passed.
