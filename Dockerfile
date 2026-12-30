# syntax=docker/dockerfile:1.7
#
# Production image for self-hosting (Coolify). Vercel does not use this file.
# Build:  docker build -t thepromptgalaxy .
# Run:    docker run -p 3000:3000 --env-file <runtime env file> thepromptgalaxy
# No secret is needed at build time; every real value is supplied to the running container as an environment variable.

ARG NODE_VERSION=22

# ---- base: Node + pnpm (version pinned by "packageManager" in package.json) ----
FROM node:${NODE_VERSION}-alpine AS base
# libc6-compat: some prebuilt native modules expect glibc symbols on Alpine.
RUN apk add --no-cache libc6-compat
RUN corepack enable
WORKDIR /app

# ---- deps: install node_modules from the lockfile only (cached unless it changes) ----
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---- builder: run the guard tests and build the Next standalone output ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# No database and no secret is needed: pages that read data are rendered per request,
# and the database is only opened on first use.
ENV NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS="--no-deprecation --max-old-space-size=4096"

# `pnpm build` is not used because its script sets an 8 GB heap. Scripts run with `node --run`,
# because calling pnpm in this stage downloads it again on every build.
# test:access fails the build if an admin page, action or endpoint skips the sign-in check;
# test:api fails it on any breaking change to /api/v1.
RUN node --run test:access && node --run test:api && node_modules/.bin/next build --webpack
# The database tools, as plain JavaScript in /app/cms, so the same image serves the site and does
# the go-live copy: docker run <image> node cms/cutover.mjs
RUN node scripts/cms/bundle.mjs .next/standalone/cms
# The repo has no public/ folder; make sure the copy in the runner stage has a source.
RUN mkdir -p public

# ---- runner: only what `node server.js` needs ----
FROM node:${NODE_VERSION}-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Locked out of /admin/? In the container: node scripts/admin-password.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/admin-password.mjs ./scripts/admin-password.mjs
# The database tools and the password reset script run from this image, where nothing else can
# supply a missing package. Fails the build, not the go-live, if one is absent.
RUN node -e "require.resolve('pg'); require.resolve('@aws-sdk/client-s3')" \
  && node cms/migrate.mjs 2>&1 | grep -q 'Set DATABASE_URI'
# Writable folder for Next's image-optimisation and fetch cache.
# images/ exists in the image so a volume mounted there inherits nextjs ownership.
RUN mkdir -p .next/cache/images && chown -R nextjs:nodejs .next/cache

USER nextjs
EXPOSE 3000

# /api/health/ answers 200 without touching the database. The trailing slash matters:
# next.config.ts sets trailingSlash: true, so /api/health redirects (308) to /api/health/.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health/ || exit 1

CMD ["node", "server.js"]
