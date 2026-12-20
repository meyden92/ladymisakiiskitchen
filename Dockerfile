FROM oven/bun:1-alpine AS base
WORKDIR /app

# --- vips ---------------------------------------------------------------------
# `sharp` links against libvips: the dev headers to install, the library to run.
FROM base AS vips-dev
RUN apk add --no-cache libc6-compat openssl vips-dev

FROM base AS vips
RUN apk add --no-cache libc6-compat openssl vips

# --- dependencies -----------------------------------------------------------
FROM vips-dev AS deps
COPY package.json bun.lock ./
RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# --- production dependencies ------------------------------------------------
# The runtime image only keeps node_modules for the maintenance scripts
# (db:migrate, auth:create-author, task); the Nitro server bundle in .output is self-contained. A
# --production install keeps dev tooling (vite, playwright, typescript, …) out.
FROM vips-dev AS prod-deps
COPY package.json bun.lock ./
RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production

# --- build ------------------------------------------------------------------
FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# No deployment URLs here on purpose: CDN_URL is read from the environment at
# runtime, so this image is not tied to any one domain.
ARG BUILD_COMMIT=unknown
ARG BUILD_TIME=unknown
ENV BUILD_COMMIT=$BUILD_COMMIT
ENV BUILD_TIME=$BUILD_TIME

RUN bun run build

# --- runtime ----------------------------------------------------------------
FROM vips AS runner

ENV NODE_ENV=production

ARG BUILD_COMMIT=unknown
ARG BUILD_TIME=unknown
ENV BUILD_COMMIT=$BUILD_COMMIT
ENV BUILD_TIME=$BUILD_TIME

# pg_dump for the nightly database backup; matches the PostgreSQL 18 server.
RUN apk add --no-cache postgresql18-client

# The oven/bun image ships a non-root `bun` user (uid 1000); reuse it rather
# than creating another one.
COPY --from=builder --chown=bun:bun /app/.output ./.output
COPY --from=prod-deps --chown=bun:bun /app/node_modules ./node_modules
COPY --from=builder --chown=bun:bun /app/package.json ./package.json

# `auth:create-author` and `task` run in the container. Bun runs the TypeScript
# directly; the scripts reach into `src/`, and tsconfig resolves the `@/`
# aliases. `src/` also carries the schema drizzle-kit migrates from.
COPY --from=builder --chown=bun:bun /app/scripts ./scripts
COPY --from=builder --chown=bun:bun /app/src ./src
COPY --from=builder --chown=bun:bun /app/tsconfig.json ./tsconfig.json

# The entrypoint migrates before the server starts, so the migrations and the
# config that finds them have to be in the image.
COPY --from=builder --chown=bun:bun /app/drizzle ./drizzle
COPY --from=builder --chown=bun:bun /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder --chown=bun:bun --chmod=755 /app/scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh

USER bun

EXPOSE 3000

ENV PORT=3000
# Nitro's bun preset reads HOST (via srvx).
ENV HOST="0.0.0.0"
ENV TZ=UTC

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["bun", ".output/server/index.mjs"]
