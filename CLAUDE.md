# Srbija kroz vekove — monorepo

An interactive atlas of Serbian statehood. There are three apps and two shared packages, managed as npm workspaces.

| Workspace | What | Port | Stack |
|---|---|---|---|
| `apps/web` | Public site (the scroll-driven atlas) | 3000 | Next.js 16, React 19, Motion, Zustand |
| `apps/admin` | Content admin panel | 3001 | Next.js 16, Server Actions |
| `apps/api` | REST API, the only DB client | 4000 | NestJS 12 (ESM), Prisma 7 + `@prisma/adapter-pg`, Postgres 17 |
| `packages/contracts` | Shared types, zod schemas and API constants (`@srb/contracts`) | — | TypeScript, zod 4 (built to `dist/`) |
| `packages/seed` | Canonical initial content (`@srb/seed/atlas.json`) | — | JSON |

## Canonical Paths

- API contract (HTTP behaviour): `docs/api-contract.md`
- Production deployment (Supabase, Render, Vercel): `docs/deployment.md`
- Shared types and schemas: `packages/contracts/src/{content,schemas,api}.ts`
- Prisma schema and migrations: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`
- DB seed script: `apps/api/prisma/seed.ts` (reads `@srb/seed/atlas.json`)
- API features: `apps/api/src/modules/<feature>/{domain,application,infrastructure,presentation}`
- API cross-cutting (config, filters, guards, prisma): `apps/api/src/shared/`
- Wikipedia sync:
  - spec: `docs/wiki-sync.md`
  - types: `packages/contracts/src/sync.ts`
  - api module: `apps/api/src/modules/wiki-sync/`
  - web reader (SSRF-guarded, robots.txt): `apps/api/src/modules/wiki-sync/infrastructure/web/`
  - Claude prompts (versioned, incl. `extract-profile.v1` for per-record sync): `apps/api/src/modules/wiki-sync/infrastructure/prompts/`
  - golden-set evals (paid; run deliberately): `apps/api/eval/{wiki-extract,profile-extract}/`
  - admin screens: `apps/admin/src/app/(shell)/{sync,suggestions,sources}` and `apps/admin/src/components/wiki/`
- Web data access: `apps/web/src/services/` (atlas API client + pure selectors)
- Web revalidation webhook: `apps/web/src/app/api/revalidate/route.ts`
- Admin API client and session: `apps/admin/src/services/`
- Docker: `docker-compose.yml` has these services:
  - `db`: Postgres, on host port 5433
  - `api`: on :4000. On start it runs `node dist/migrate.js`, then the server.
  - `seed`: opt-in, under the `seed` profile; runs `node dist/seed.js` in the same image.
  - The migrator (`apps/api/src/shared/database/migrator.ts`) replaces the Prisma CLI in the image. It shares Prisma's `_prisma_migrations` table, checksums and advisory lock, so `prisma migrate dev` / `status` still work locally. Keep new migrations to plain SQL files (`*.sql` is LF via `.gitattributes`, since checksums are byte-exact).
  - Images are built from `apps/api/Dockerfile`, using the repo root as the build context. Ignore rules are in `apps/api/Dockerfile.dockerignore`.

## Conventions

- Next.js apps follow the `react-nextjs-rn` skill: thin routes, stateful `src/components/` ↔ stateless `src/ui/` mirror, services without React, early returns with blocks, `export default function`.
- The api follows the `nestjs-clean-architecture` skill. The one deliberate deviation: request bodies are validated with the shared zod schemas through Nest 12's `StandardSchemaValidationPipe` (strict objects reject unknown keys) instead of class-validator DTOs, so admin forms and the api share one definition.
- Nest 12 is ESM-only: relative imports end in `.js`, tests run on Vitest. See `apps/api/AGENTS.md`.
- Never use `any`. Never read `process.env` outside a config module.
- Changing a contract means editing `packages/contracts`, then running `npm run build -w @srb/contracts`. Consumers import from `dist/`.

## Commands (repo root)

```bash
npm install            # also builds @srb/contracts
npm run db:setup       # docker postgres + migrate + seed
npm run dev            # api + web + admin together
npm run docker:up      # or: db + api in docker (migrates on start), then `npm run dev:apps` for web + admin
npm run verify         # contracts build + typecheck + lint + tests (run before finishing any change)
npm run build          # production builds (web build needs the api reachable at API_URL)
```
