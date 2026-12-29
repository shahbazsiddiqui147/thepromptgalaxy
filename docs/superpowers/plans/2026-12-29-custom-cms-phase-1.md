# Custom CMS, phase 1: schema and copy

**Goal:** new `cms` tables, a one-time copy from Payload's tables, and a check that proves nothing was lost.

**Architecture:** Drizzle defines the tables in a `cms` Postgres schema and `drizzle-kit` writes the SQL migration. The copy is plain SQL run in one transaction. It reads `public`, writes `cms`, and stops if anything cannot be carried over faithfully. Nothing here changes the running app.

**Stack:** drizzle-orm 0.45.2, drizzle-kit 0.31.7, pg 8.20.0 (the versions already in the lockfile), Postgres 17, `node:test` with `tsx`.

**Spec:** [`../specs/2026-12-29-custom-cms-design.md`](../specs/2026-12-29-custom-cms-design.md), sections 4 and 5.

## Files

| File | Responsibility |
| --- | --- |
| `src/db/schema.ts` | Table definitions |
| `src/db/migrations/` | Generated SQL (Payload's `src/migrations/` is left alone) |
| `src/db/migrate.ts` | `migrateCms(pool)` |
| `src/db/sql/source-views.sql` | Temporary views giving each prompt's current content, draft or published |
| `src/db/sql/copy.sql` | Checks, then inserts |
| `src/db/copy.ts` | `copyFromPayload(pool)` |
| `src/db/verify.ts` | `verifyCopy(pool)`, `checkMediaUrls(files, baseUrl)` |
| `src/lib/auth/password.ts` | `hashPassword`, `verifyPassword` (scrypt, and Payload's PBKDF2) |
| `scripts/cms/{migrate,copy,verify}.ts` | Command-line entry points, reading `DATABASE_URI` |
| `tests/cms/payload-schema.sql` | Schema-only dump of Payload's tables, so tests do not need Payload |
| `tests/cms/*.test.ts` | `pnpm test:db`, which needs `TEST_DATABASE_URI` on localhost |

`test:db` needs a database, so it is not added to the Docker build.

## Tasks

Each task: write the test, watch it fail, implement, watch it pass, commit.

1. **Dependencies and fixture.** Add the three libraries at the locked versions. Apply Payload's migrations to an empty local database and dump `public` (schema only) to the fixture.
2. **Passwords.** `verifyPassword(password, stored)` accepts `scrypt$N$r$p$salt$key` and `pbkdf2-sha256$25000$salt$hash`. Tests: right and wrong password for both, malformed strings return false.
3. **Schema and migration.** Tests: migrating twice is a no-op; `public` is untouched; a submission image over 5 MB or not JPG/PNG/WebP is rejected; deleting a customer removes sessions and saves; deleting media that a prompt uses is refused.
4. **Copy.** Tests: ids, slugs, millisecond timestamps and relations are kept; drafts come from the latest version; new ids continue after Payload's sequences; admin and customer passwords still verify; a second run is refused.
5. **Stop conditions.** Each copies nothing: article body with content; newer draft on a published prompt; published prompt missing a required field; content type flag out of step; media without a filename.
6. **Verification.** Tests: passes after a copy; reports the table after a row is altered or removed; lists media URLs that do not answer 200.
7. **Command line.** Run all three scripts against a fresh local database, then typecheck, the existing tests and the build.

## Done when

`pnpm test:db` and the existing test scripts pass, the build succeeds, and the branch is pushed. Then you take a fresh production dump for the rehearsal copy.
