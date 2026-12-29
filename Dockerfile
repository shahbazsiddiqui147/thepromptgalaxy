# syntax=docker/dockerfile:1.7
#
# Production image for self-hosting (Coolify). Vercel does not use this file.
# Build:  docker build -t thepromptgalaxy .
# Run:    docker run -p 3000:3000 --env-file <runtime env file> thepromptgalaxy
# No secret is needed at build time (see the placeholders in the builder stage);
# every real value is supplied to the running container as an environment variable.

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

# ---- builder: generate Payload types and build the Next standalone output ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Placeholders only, to let payload.config.ts load while building. They live in this
# stage and are NOT copied to the runtime image. The build never connects to a
# database: every page that reads data is rendered per request.
ENV DATABASE_URI=postgresql://build:build@127.0.0.1:1/build \
    PAYLOAD_SECRET=build-time-placeholder-not-a-secret \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS="--no-deprecation --max-old-space-size=6144"

# `pnpm build` is not used because its script hard-codes an 8 GB heap, and the
# Vercel-oriented build runs the same two steps anyway.
# src/payload-types.ts is committed. Generating it here meant loading the Payload
# config through its CLI, which can hang or silently do nothing on the server.
# After changing a collection or global, run `pnpm generate:types` and commit it.
RUN test -s src/payload-types.ts && pnpm test:access && pnpm test:api && pnpm exec next build --webpack
# The password reset script runs in the final image and needs the pg driver there.
RUN cd .next/standalone && node -e "require.resolve('pg')"
# The repo has no public/ folder; make sure the copy in the runner stage has a source.
RUN mkdir -p public

# ---- migrator (optional, one-off): runs Payload migrations against DATABASE_URI ----
# The runner image has no Payload CLI, so migrations run from this stage instead:
#   docker build --target migrator -t thepromptgalaxy-migrate .
#   docker run --rm -e DATABASE_URI=... -e PAYLOAD_SECRET=... thepromptgalaxy-migrate
# (the default build target is the last stage, `runner`, so this does not affect normal builds)
FROM base AS migrator
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NODE_ENV=production keeps Payload from pushing the schema on connect; the
# migrator must only ever apply the files in src/migrations.
ENV NODE_ENV=production NODE_OPTIONS="--no-deprecation"
CMD ["pnpm", "payload", "migrate"]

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
