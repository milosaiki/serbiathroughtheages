# api: Srbija kroz vekove REST API

NestJS 12 (ESM) + Prisma 7 (`@prisma/adapter-pg`) + Postgres 17. This is the only database client.
`apps/web` and `apps/admin` call it server-side. The HTTP contract is in
[`docs/api-contract.md`](../../docs/api-contract.md), and the shapes are in `@srb/contracts`.

## Quick start

```bash
# from the repo root
npm run db:up                      # docker postgres on localhost:5433
cp apps/api/.env.example apps/api/.env   # then set JWT_SECRET / REVALIDATE_SECRET
npm run db:migrate -w api          # prisma migrate deploy
npm run db:seed -w api             # canonical content + admin user (ADMIN_EMAIL / ADMIN_PASSWORD)
npm run start:dev -w api           # http://localhost:4000/v1
```

| Script | What |
|---|---|
| `start:dev` | watch mode (runs `prisma generate` first) |
| `build` / `start:prod` | `nest build` to `dist/`, then `node dist/main.js` |
| `typecheck` / `lint` / `test` | tsc, oxlint (type-aware), vitest (unit + e2e, no DB needed) |
| `db:migrate` | `prisma migrate deploy` (apply committed migrations) |
| `db:migrate:dev` | `prisma migrate dev` (create a new migration while developing) |
| `db:seed` | `tsx prisma/seed.ts`: idempotent upsert, never deletes |

## Configuration

Every variable is documented in [`.env.example`](./.env.example). The config is validated with zod at boot
(`src/shared/config/app-config.ts`), and that module is the only place the environment is read.
`REVALIDATE_SECRET` must match the web app's value.

## Layout

```
prisma/              schema.prisma, migrations/, seed.ts
prisma.config.ts     Prisma 7 CLI config (loads .env)
src/
  main.ts, app.module.ts, app.setup.ts   bootstrap, global pipe and filter, prefix /v1, helmet
  generated/prisma/  Prisma client (generated, gitignored)
  shared/            config, domain errors, ApiError filter, schema pipe, Prisma service and mappers
  modules/<feature>/{domain,application,infrastructure,presentation}
    atlas/           GET /v1/atlas: in-process cache (60 s TTL plus invalidation), strong ETag, 304
    content/         /v1/admin/{resource} CRUD for the 7 resources, reference checks, delete guards
    auth/            login (throttled 5/min/IP), me, JWT guard, scrypt hasher
    health/          GET /v1/health (SELECT 1, 503 when the DB is down)
test/                e2e suite and in-memory fakes of the ports
```

### Design notes

- **Clean Architecture.** Domain and application code are framework-free apart from `@Injectable`. Ports
  are abstract classes such as `ContentRepository`, `ContentChangedNotifier`, `AtlasReader`, `AtlasCache`,
  `PasswordHasher` and `AccessTokenService`, and each module binds them to adapters.
- **One generic content stack.** `content/domain/resource-definitions.ts` holds the per-resource rules:
  how an entity is built, and which ids it references. Reference validation on writes and delete guards
  both derive from the same `references()` function. The five use cases are generic over the resource,
  and `presentation/content-controller.factory.ts` builds one thin controller per resource with that
  resource's shared zod schemas.
- **Validation.** Bodies and params go through Nest's `StandardSchemaValidationPipe`, using the
  `@srb/contracts` zod schemas rather than class-validator DTOs. Failures become
  `400 { issues: [{ path, message }] }`.
- **After a write**, `AtlasRefreshNotifier` clears the atlas cache, then fire-and-forgets
  `POST WEB_REVALIDATE_URL`.
- **Database constraints** mirror the zod rules. The CHECK constraints (enums, year ordering, paired
  lon/lat) and NOT NULL arrays are hand-written at the end of the init migration.

## Docker

The build context is the monorepo root:

```bash
docker build -f apps/api/Dockerfile -t srb-api .
docker run -p 4000:4000 -e DATABASE_URL=... -e JWT_SECRET=... srb-api   # migrates, then serves
```

The image is about 250 MB: Alpine with just the `node` binary, production dependencies with peer and optional dependencies omitted, and only the Postgres query compiler from `@prisma/client`. It does not contain the Prisma CLI.

**Migrations at startup.** The container runs `node dist/migrate.js` (from `src/migrate.ts`, logic in `src/shared/database/`) before the server, and stops if a migration fails. It is compatible with `prisma migrate deploy`:

- It reads the same `prisma/migrations/*/migration.sql` files, in lexical order.
- It writes the same `_prisma_migrations` rows, using the sha256 of the file as the checksum.
- It takes the same advisory lock (72707369), so concurrent replicas and the Prisma CLI never collide.
- It refuses to continue past a failed migration until you run `prisma migrate resolve`.

Use `prisma migrate dev` locally to author migrations as usual. Outside Docker, `npm run db:migrate:deploy -w api` runs the same migrator against `dist/`.

**Seeding** never runs automatically, because it would overwrite admin edits to seeded rows. To run it explicitly:

```bash
docker run --rm -e DATABASE_URL=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... srb-api node dist/seed.js
```

From the repo root, `npm run docker:seed` does the same.
