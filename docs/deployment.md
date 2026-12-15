# Deployment

The production setup and how to stand up each part of it from scratch.

| Part | Host | Region | Notes |
|---|---|---|---|
| Database (Postgres 17) | Supabase (Pro org) | `eu-central-1` (Frankfurt) | Used only by the API, through the **session** pooler |
| `apps/api` | Render web service (Docker) | Frankfurt | Always on: runs the wiki-sync cron in-process |
| `apps/web` | Vercel project | functions in `fra1` | Pages are cached (ISR) and refreshed by the API's revalidation webhook |
| `apps/admin` | Vercel project | functions in `fra1` | Calls the API server-side only |
| DNS | Cloudflare | — | Optional; default `*.onrender.com` / `*.vercel.app` URLs work too |

```
browser ──► web (Vercel) ──┐
browser ──► admin (Vercel) ┼──► api (Render) ──► Postgres (Supabase, session pooler :5432)
                           │        │
                           └────────┘ POST /api/revalidate after every admin write
```

**Set things up in this order:** database → API → seed → web → admin → wire up revalidation. `next build` for the web app fetches the atlas from the API, so the API must be live and seeded before the first web build.

---

## 0. Secrets to generate first

Generate two random values and keep them in your password manager:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # REVALIDATE_SECRET
```

`REVALIDATE_SECRET` goes into both the API and the web app, and the two values must be identical.

---

## 1. Database — Supabase

1. **Create the project** in your Pro organization.
   - Region: **Central EU (Frankfurt) / `eu-central-1`**, next to the Render API.
   - Compute: Micro is enough. The whole dataset is under a few MB, and readers hit the web app's cache, not the database.
   - Save the database password.

2. **Turn off the Data API.** This is required for security.
   Prisma creates every table in the `public` schema, and Supabase publishes `public` through its REST API (PostgREST) with row-level security off. Anyone holding the project's anon key could then read and write every table, admin users included. The app never uses that API.
   *Project Settings → Data API → disable.*
   If you keep it on for some reason, enable RLS on every table and add no policies. The API connects as `postgres`, which bypasses RLS.

3. **Raise the pooler's pool size.**
   *Database → Connection pooling → Pool size* → **30**.
   In session mode, each API connection holds one pooler slot. The API's pool opens up to 10, and during a Render deploy the old and new instances run side by side. The Micro default (about 15) can then run out and refuse connections.

4. **Copy the session-mode connection string.**
   *Connect → Connection string → Session pooler* (host `aws-0-eu-central-1.pooler.supabase.com`, **port 5432**). Then add the TLS parameters:

   ```
   postgresql://postgres.<project-ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require&uselibpqcompat=true
   ```

   - **Never use the transaction pooler (port 6543).** The migrator and the wiki-sync locks take session-level advisory locks (`pg_advisory_lock`), which must stay on one connection. Through the transaction pooler, a lock could be taken on one connection and released on another, which breaks migrations and lets two syncs run at once.
   - **Why the TLS parameters:** recent `pg` treats `sslmode=require` as "also verify the certificate", which fails against Supabase's own certificate authority with `self-signed certificate in certificate chain`. `uselibpqcompat=true` restores the libpq meaning of `require`: encrypted, certificate not checked. If your `pg` version rejects that flag, use `sslmode=no-verify` instead. To verify the certificate properly, add Supabase's CA certificate to the image and use `sslmode=verify-full&sslrootcert=<path>`.
   - The direct host (`db.<ref>.supabase.co`) is IPv6-only unless you buy the IPv4 add-on, and Render may not support outbound IPv6. The session pooler works over IPv4 and supports everything the API needs.

5. **Backups.** Pro keeps daily backups for 7 days. If losing up to a day of admin edits is too much, add point-in-time recovery (PITR), a paid add-on.

---

## 2. API — Render

### Create the service

*New → Web Service →* connect the GitHub repo.

| Setting | Value |
|---|---|
| Runtime / Language | **Docker** |
| Branch | `main` |
| Region | **Frankfurt** |
| Root Directory | *(empty: the repo root)* |
| Dockerfile Path | `apps/api/Dockerfile` |
| Docker Build Context Directory | `.` (repo root: the image needs `packages/contracts` and `packages/seed`) |
| Instance type | **Starter** or above. Free instances sleep, and the monthly sync cron would never fire. |
| Instances | **1**. The cron runs inside the process; see "Scaling" below. |

Advanced settings:

| Setting | Value |
|---|---|
| Health Check Path | `/v1/health` |
| Pre-Deploy Command | `node dist/migrate.js` |
| Docker Command | `node dist/main.js` |
| Auto-Deploy | On commit |
| Build Filters → Included paths | `apps/api/**`, `packages/**`, `package.json`, `package-lock.json` |

By default the image runs migrations and then starts the server. Splitting them into a pre-deploy command means a failed migration stops the deploy while the old instance keeps serving, and the new instance starts fast enough for Render's health check. The migrator takes Prisma's advisory lock, so it can't run twice at once.

The build filters stop web- or admin-only commits from rebuilding the API. Ignore rules for the build are in `apps/api/Dockerfile.dockerignore`, which BuildKit picks up next to the Dockerfile. If a Render build ever sends a huge context or copies `node_modules`, that file is not being applied.

### Environment variables

Every variable is validated at boot (`apps/api/src/shared/config/app-config.ts`), and the API refuses to start on bad config. `apps/api/.env.example` documents each one.

| Variable | Value |
|---|---|
| `DATABASE_URL` | The session-pooler string from step 1.4 |
| `JWT_SECRET` | Generated in step 0 (at least 32 characters) |
| `JWT_TTL_SECONDS` | `28800` (8 h; admins log in again after that) |
| `REVALIDATE_SECRET` | Generated in step 0, the same value as the web app |
| `WEB_REVALIDATE_URL` | *Leave empty for now*; set it in step 5 once the web app has a URL |
| `CORS_ORIGINS` | *Empty.* Browsers never call the API directly. |
| `WIKI_SYNC_ENABLED` | `true` |
| `WIKI_SYNC_CRON` | `0 3 1 * *` (UTC, the 1st of each month) |
| `WIKI_USER_AGENT` | `SrbijaKrozVekove/1.0 (https://<your-site>; <ops contact address>)`. Wikimedia policy requires a URL or contact address. Use a project or ops address, not a personal one. |
| `WIKI_SYNC_STALE_MINUTES` | `60` |
| `ANTHROPIC_API_KEY` | Optional. Without it, sync skips the Claude extraction step. A cold run costs about $1; an unchanged article costs about $0. |
| `ANTHROPIC_MODEL` / `ANTHROPIC_EFFORT` | Defaults are fine (`claude-opus-5-5` / `medium`) |

Leave `PORT` unset. Render injects it, and the API reads it.

### Check it

Once the deploy is live:

```bash
curl https://<api>.onrender.com/v1/health
```

The deploy log should show the pre-deploy step applying all migrations under `apps/api/prisma/migrations/`.

### Scaling

Keep **one** instance. The wiki-sync cron is registered inside the process, so every extra instance fires it too. Advisory locks stop two syncs from running at once, but the extra triggers are noise. Before scaling out, set `WIKI_SYNC_ENABLED=false` on the web service and trigger the sync from a Render Cron Job that calls `POST /v1/admin/sync/runs`. Manual runs from the admin already return `202` and run in the background.

---

## 3. Seed the content — once

The seed loads the canonical content from `packages/seed/atlas.json` and creates the first admin user.

> **Run it once, on an empty database.** The seed upserts canonical rows, so it overwrites any admin edits to seeded records. Never make it part of a deploy.

1. In the Render service, add `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters) to the environment. Saving them triggers a redeploy; let it finish.
2. Open *Shell* on the service. The working directory is `/repo/apps/api`. Run:
   ```bash
   node dist/seed.js
   ```
3. Remove `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the environment afterwards.

---

## 4. Web — Vercel

*Add New → Project →* import the same repo.

| Setting | Value |
|---|---|
| Root Directory | `apps/web` |
| Framework Preset | Next.js (auto-detected) |
| Build / Install commands | Defaults. Vercel installs from the repo root (npm workspaces), and the root `postinstall` builds `@srb/contracts`. |
| Include files outside the root directory | On (the default; the workspace packages live outside `apps/web`) |
| Node.js version | 24.x (the API image runs Node 24; `engines` requires ≥ 22) |
| Functions region | *Settings → Functions →* **Frankfurt (`fra1`)**, next to the API |

Environment variables (Production):

| Variable | Value |
|---|---|
| `API_URL` | `https://<api>.onrender.com`, or your API domain. Server-side only; also read at build time. |
| `REVALIDATE_SECRET` | The same value as the API |
| `CONTENT_REVALIDATE_SECONDS` | `3600`. A fallback refresh interval; admin edits show up immediately through the webhook. |
| `SITE_URL` | The public origin, e.g. `https://<your-domain>`. Used for canonical and hreflang URLs; if unset they point to localhost. |

Deploy. If the build fails while fetching the atlas, the API isn't reachable at `API_URL`. The build fails on purpose rather than shipping an empty site.

**Plan:** Vercel's Hobby plan is for non-commercial use only. If the site carries ads, sponsorship or any revenue, use Pro.

---

## 5. Admin — Vercel

Make a second Vercel project from the same repo.

| Setting | Value |
|---|---|
| Root Directory | `apps/admin` |
| Everything else | Same as the web project (Node 24.x, functions in `fra1`) |

Environment variables (Production):

| Variable | Value |
|---|---|
| `API_URL` | The same API URL as the web app |
| `PUBLIC_SITE_URL` | The web app's public origin. Used for "view on site" links. |

Session cookies are marked `Secure` automatically in production.

**Previews write to production data.** Vercel preview deployments of the admin use the same `API_URL`, so anything saved in a preview changes production. Either set `API_URL` for the Production environment only (previews then can't reach an API), or keep that in mind when testing admin branches.

---

## 6. Connect revalidation

Back in the Render API's environment:

| Variable | Value |
|---|---|
| `WEB_REVALIDATE_URL` | `https://<web-production-domain>/api/revalidate` |

Use the production domain, not a preview URL. After every admin write, the API POSTs to this URL with the `x-revalidate-secret` header and a 3-second timeout, and doesn't wait for the result. If the secret doesn't match, or the web app has none, the endpoint returns 401 or 503 and the site keeps serving stale pages until `CONTENT_REVALIDATE_SECONDS` runs out.

---

## 7. Custom domains (optional)

In Cloudflare DNS, set records to **DNS only** (grey cloud). Vercel and Render issue their own TLS certificates and expect to receive traffic directly.

| Record | Target | Then |
|---|---|---|
| apex / `www` | Vercel's values, shown under *Project → Domains* | Add the domain in the web project |
| `admin` | `cname.vercel-dns.com` | Add the domain in the admin project |
| `api` | `<api>.onrender.com` | Add it under the Render service's *Custom Domains* |

After switching domains, update `SITE_URL` (web), `PUBLIC_SITE_URL` (admin), `API_URL` (web and admin) and `WEB_REVALIDATE_URL` (API), then redeploy web and admin. Their values are read at build and run time.

---

## 8. Smoke test

- [ ] `GET https://<api>/v1/health` returns OK
- [ ] The site loads in each language, and atlas content is present
- [ ] Admin: log in with the seeded user
- [ ] Admin: edit a record's title → the public page shows the change within a few seconds (revalidation works)
- [ ] Admin → Sync: start a manual run → it shows as running and later finishes (the API log shows the per-call Claude cost if `ANTHROPIC_API_KEY` is set)
- [ ] Supabase: *Advisors → Security* reports nothing about the `public` schema

---

## Day-to-day

**Deploying.** Pushing to `main` deploys whatever changed: Render rebuilds the API if `apps/api` or `packages` changed, and Vercel rebuilds web and admin. Migrations run in the API's pre-deploy step. If one fails, the deploy stops and the previous version keeps serving.

**Migrations must be backward-compatible.** During a deploy, the old API runs against the already-migrated schema for a short time, and a rollback brings back old code without undoing migrations. Add first and remove later: add the new column, ship code that uses it, then drop the old column in a later release. Keep migrations as plain SQL files (see the root `CLAUDE.md`).

**Rolling back.** Render: *Events → Rollback* to a previous deploy. Vercel: *Deployments → Instant Rollback*. Neither touches the database. To undo data, restore a Supabase backup.

**Checking migration state from your machine.** Put the same session-pooler `DATABASE_URL` in your shell environment, not in a committed file, and run `npm exec -w api -- prisma migrate status`. Never put the production URL in `apps/api/.env`, or local `db:seed` / `db:migrate` would run against production.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `self-signed certificate in certificate chain` | `DATABASE_URL` lacks `uselibpqcompat=true` (or `sslmode=no-verify`); see step 1.4 |
| `prepared statement … already exists`, lock errors, or a sync that runs twice | `DATABASE_URL` points at the transaction pooler (port 6543); use port **5432** |
| `Max client connections reached` / `too many clients`, usually during deploys | The pooler's pool size is too small; raise it (step 1.3) |
| API restarts in a loop with a config error | A variable failed validation; the error names it. Common ones: `JWT_SECRET` under 32 characters, `REVALIDATE_SECRET` under 16 while `WEB_REVALIDATE_URL` is set, `WIKI_USER_AGENT` without contact info |
| Render deploy times out on the health check | The Docker Command still runs `migrate.js && main.js`; split them as in step 2 |
| Web build fails fetching the atlas | The API is down or `API_URL` is wrong in the web project |
| Admin edits don't show on the site | `WEB_REVALIDATE_URL` is unset or points at a preview, or the two `REVALIDATE_SECRET` values differ. Check the API log for the webhook response. |
| The monthly sync never ran | The Render instance is on the free tier (it sleeps), `WIKI_SYNC_ENABLED=false`, or `WIKI_USER_AGENT` is missing |
| Admin login works, then logs out on refresh | The admin isn't served over HTTPS (session cookies are `Secure` in production) |
