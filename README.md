# Srbija kroz vekove — Serbia Through the Ages

An interactive atlas of Serbian statehood from Raška (1166) to today. It has three parts: the public site, a REST API, and a content admin panel.

```
                ┌──────────────┐   GET /v1/atlas (server-side, tag-cached)
 visitors ────▶ │  apps/web    │ ─────────────────────────────┐
                │  Next.js     │ ◀── POST /api/revalidate ──┐  │
                └──────────────┘                            │  ▼
                                                     ┌──────────────┐     ┌────────────┐
                ┌──────────────┐  /v1/auth, /v1/admin │  apps/api    │ ──▶ │ PostgreSQL │
 editors ─────▶ │  apps/admin  │ ───────────────────▶ │  NestJS      │     └────────────┘
                │  Next.js     │  (bearer JWT, server)└──────────────┘
                └──────────────┘
```

- **web** (`:3000`) renders the atlas from one `GET /v1/atlas` call. That response is cached in Next's data cache with the `atlas` tag.
- **api** (`:4000`) is the only database client. It serves the public atlas plus authenticated CRUD for eras, people, battles, reigns, dynasties, cities and places. After every write it calls the web app's revalidation webhook, so edits go live immediately.
- **admin** (`:3001`) lets editors log in and manage content. It calls the api from the server only, and keeps the session token in an httpOnly cookie.
- **packages/contracts** holds the types and zod schemas that all three share. **packages/seed** holds the initial content.

## Getting started

Requirements: Node 22+, Docker.

```bash
npm install
cp apps/api/.env.example apps/api/.env          # local defaults work with docker-compose
cp apps/web/.env.example apps/web/.env.local
cp apps/admin/.env.example apps/admin/.env.local
npm run db:setup     # start Postgres (port 5433), run migrations, seed content + admin user
npm run dev          # api :4000 · web :3000 · admin :3001
```

The admin login is whatever `ADMIN_EMAIL` / `ADMIN_PASSWORD` were set to in `apps/api/.env` when you ran the seed.

### Run the api in Docker

The api can run as a container instead, alongside Postgres. Migrations run automatically before it starts:

```bash
cp apps/api/.env.example apps/api/.env   # secrets; DATABASE_URL is overridden to point at the db container
npm run docker:up      # = docker compose up -d --build: db, then the api, which migrates on start, on :4000
npm run docker:seed    # first time only: content + admin user
npm run dev:apps       # web :3000 + admin :3001 on the host, talking to the containerised api
```

`npm run docker:logs` follows the api logs, and `npm run docker:down` stops everything (the DB volume is kept). The container reaches the web app's revalidation webhook through `host.docker.internal:3000`; override it with `WEB_REVALIDATE_URL`. Seeding is opt-in, because it overwrites admin edits to seeded rows.

Don't run `npm run dev` at the same time, because it starts a second api on :4000. Use `dev:apps` instead.

## Scripts

| Command | What |
|---|---|
| `npm run dev` | All three apps in watch mode |
| `npm run db:setup` | `db:up` + `db:migrate` + `db:seed` |
| `npm run docker:up` / `docker:seed` / `docker:logs` / `docker:down` | Containerised db + api |
| `npm run dev:apps` | web + admin only (pair with the dockerised api) |
| `npm run verify` | Build contracts, then typecheck + lint + test every workspace |
| `npm run build` | Production builds. The web build prerenders pages, so the api must be reachable at `API_URL` |

See `CLAUDE.md` for the layout map and conventions, and `docs/api-contract.md` for the API.
