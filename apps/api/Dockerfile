# syntax=docker/dockerfile:1.7
# Production image for apps/api. Build context is the MONOREPO ROOT (the api depends on the
# @srb/contracts and @srb/seed workspace packages):
#
#   docker build -f apps/api/Dockerfile -t srb-api .
#
# The container applies pending migrations, then starts the server:
#   default CMD      node dist/migrate.js && node dist/main.js
#   seed (one-off)   docker run --rm -e DATABASE_URL=... srb-api node dist/seed.js
#
# Size: the runtime is plain Alpine + the node binary (no npm/yarn/corepack), production deps
# without peer deps (that is what drops the ~245 MB Prisma CLI), and only the Postgres query
# compiler of @prisma/client. Migrations run through dist/migrate.js, which is compatible with
# `prisma migrate deploy` (same _prisma_migrations table, same advisory lock).
#
# Ignore rules: apps/api/Dockerfile.dockerignore (BuildKit picks it up next to this file).

# Keep these two in lockstep: the node binary is copied from the first onto the second.
ARG NODE_IMAGE=node:24.22.3-alpine3.24
ARG ALPINE_IMAGE=alpine:3.24

# ---- deps: full workspace install for building --------------------------------------------
FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/contracts packages/contracts
COPY packages/seed packages/seed
COPY apps/api/package.json apps/api/
# npm ci checks the lockfile against every workspace manifest, so the other apps' package.json are needed.
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace=api --workspace=@srb/contracts --workspace=@srb/seed --include-workspace-root=false \
 && npm run build --workspace=@srb/contracts

# ---- build: Prisma client + nest build + bundled seed (dist/main.js, dist/migrate.js, dist/seed.js)
FROM deps AS build
COPY apps/api apps/api
RUN npm run build --workspace=api

# ---- prod-deps: production dependencies only, pruned --------------------------------------
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/seed/package.json packages/seed/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
# --omit=peer --omit=optional: @prisma/client lists the Prisma CLI (and typescript) as optional peers,
# which npm flags "devOptional" and keeps unless BOTH dev and optional are omitted; it would
# otherwise install them, pulling in Studio, an embedded Postgres, React and TypeScript.
# The generated client loads only the Postgres query compiler, so the other databases' wasm goes.
# react/react-dom are orphans here (declared by apps/web and apps/admin, required by nothing in the api tree).
RUN npm ci --omit=dev --omit=peer --omit=optional --ignore-scripts \
      --workspace=api --workspace=@srb/contracts --workspace=@srb/seed --include-workspace-root=false \
 && mkdir -p apps/api/node_modules \
 && cd node_modules/@prisma/client/runtime \
 && rm -f ./*mysql* ./*sqlite* ./*sqlserver* ./*cockroachdb* ./query_compiler_small_* \
 && cd /repo \
 && find node_modules -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' -o -name '*.md' -o -name '*.markdown' \) -delete \
 && rm -rf node_modules/react node_modules/react-dom node_modules/scheduler \
 && npm cache clean --force

# ---- runtime: Alpine + node binary only -------------------------------------------------
FROM ${NODE_IMAGE} AS node-binary

FROM ${ALPINE_IMAGE} AS runtime
RUN apk add --no-cache libstdc++ \
 && addgroup -S -g 1000 node \
 && adduser -S -u 1000 -G node -h /home/node node
COPY --from=node-binary /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=prod-deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=build /repo/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /repo/packages/seed/package.json /repo/packages/seed/atlas.json ./packages/seed/
COPY --from=build /repo/apps/api/package.json ./apps/api/package.json
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/prisma/migrations ./apps/api/prisma/migrations
WORKDIR /repo/apps/api
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/v1/health" > /dev/null || exit 1
# Migrate first; a failed migration stops the container before the server starts.
CMD ["sh", "-c", "node dist/migrate.js && exec node dist/main.js"]
