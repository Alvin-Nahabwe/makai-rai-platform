# docker/Dockerfile
# Multi-stage production build for Next.js application

# --- Base stage ---
# The Node major lives in .nvmrc, which CI reads directly (actions/setup-node's
# `node-version-file`) and which nvm/fnm/asdf read locally. Docker CANNOT read a
# file in a FROM line, so the major in this FROM is an unavoidable restatement of it.
# __tests__/lint/node-version-alignment.test.ts fails if the two ever diverge --
# see register row D-192 for why three unaligned numbers described one app.
# The image is pinned by its multi-platform index digest (RL 7.7), and the tag is
# a literal so Dependabot can read and bump it. To move the pin, read the digest
# with `docker buildx imagetools inspect node:<major>-alpine`.
# __tests__/lint/compose-image-pins.test.ts fails if the digest goes missing.
FROM node:22-alpine@sha256:0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402 AS base

# --- Builder stage ---
FROM base AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# `prisma generate` sends no usage check to checkpoint.prisma.io (the owner's answer of 2 Dec 2026).
# Guarded by __tests__/lint/telemetry-off.test.ts.
ENV CHECKPOINT_DISABLE=1
RUN npx prisma generate
# No anonymous telemetry from `next build` (the owner's answer of 2 Dec 2026).
# Guarded by __tests__/lint/telemetry-off.test.ts.
ENV NEXT_TELEMETRY_DISABLED=1
# The build's output still reaches this build's log (`cat`), a failed build fails the step, and so does a
# failed check. scripts/check-standalone.mjs (NFR-SEC-17) refuses an image whose build traced the whole
# project, or put a test path, an .env* file or application source into .next/standalone. Alpine's `sh` is
# busybox ash, which has no `pipefail`, so the build's status is kept in a variable instead of a pipe.
# The build's output appears in the image build log only after the build ends, not while it runs.
# __tests__/lint/standalone-check-wiring.test.ts runs this line.
RUN npm run build > /tmp/build.log 2>&1; status=$?; cat /tmp/build.log; test "$status" -eq 0 && node scripts/check-standalone.mjs /tmp/build.log

# --- Migrator stages ---
# Migrations and the first administrator's account are run from an image of their own. The runner stage below holds no Prisma
# CLI: it copies `.next/standalone`, whose dependency trace holds only what the application imports. `npx` there would have to
# fetch an unpinned CLI from the network, in production.
#
# scripts/migrator-image.mjs collects what the migrator needs from the installed packages: the Prisma CLI and what it depends
# on by package-lock.json, the schema and migrations, a Prisma configuration, and the seed as one file. Nothing else of the
# project is in the image: no source, no tests, no build output.
# __tests__/integration/migrator-image.test.ts holds both stages.
FROM builder AS migrator-files
RUN node scripts/migrator-image.mjs /migrator

# This stage stands before `runner` so that a plain `docker build` with no `--target` still produces the serving image. In
# compose it sits behind the `tools` profile, so `up` never starts it (docker/docker-compose.prod.yml).
#
# `npx` here is a stand-in, not npm's. The npm CLI in the base image carries cross-spawn 7.0.6 (CVE-2026-137199, register row
# D-456), so this stage deletes npm, its two bin links and npx. Every operator command is written `migrator npx prisma ...`,
# and the CMD below is too, so docker/npx-standin.sh is installed under the name `npx`. It runs one tool from
# /app/node_modules/.bin, passes the arguments through unchanged, and refuses (exit 127) a missing tool, any flag (-y, --yes)
# and anything that is not a bare tool name; it never downloads. The rm comes first: it would delete the stand-in otherwise.
# __tests__/lint/no-npm-in-images.test.ts holds this.
FROM base AS migrator
WORKDIR /app
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --chmod=0755 docker/npx-standin.sh /usr/local/bin/npx
COPY --from=migrator-files /migrator ./
# No usage check to checkpoint.prisma.io, also when the image is run without the compose file.
ENV CHECKPOINT_DISABLE=1
# The files belong to root, so the user that runs them cannot change them.
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Runner stage (production) ---
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# Listen on every interface. The standalone `server.js` binds to $HOSTNAME
# (node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md),
# and Docker sets HOSTNAME to the container id, which resolves to the container's bridge
# address and not to loopback. Without this line nothing answers on 127.0.0.1:3000 inside
# the container, so the healthcheck in docker/docker-compose.prod.yml (which runs there,
# bypassing nginx) can never pass. D-236. An ENV here replaces the runtime default.
# __tests__/unit/health-route.test.ts holds this to the runner stage.
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# The serving image runs `node server.js` and its healthcheck is a `node -e fetch(...)`, so it needs no npm.
# The base image's npm carries cross-spawn 7.0.6 (CVE-2026-137199, register row D-456); delete it, its two bin
# links and npx while still root. __tests__/lint/no-npm-in-images.test.ts holds this.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
