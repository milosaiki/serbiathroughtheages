# API contract (v1)

The NestJS api (`apps/api`) is the only thing that talks to Postgres. The public site (`apps/web`) and the admin (`apps/admin`) both call it **server-side only**: no browser ever calls the api directly, and the admin's JWT never reaches client JavaScript.

All types and request schemas live in `@srb/contracts` (`packages/contracts/src`). This document describes the HTTP behaviour; the package is the source of truth for shapes.

Base URL: `API_URL` (local `http://localhost:4000`). All routes are under `/v1`. JSON keys are camelCase, matching the contract types exactly.

## Errors

Every non-2xx body is an `ApiError`:

```json
{ "statusCode": 400, "error": "Bad Request", "message": "Validation failed", "issues": [{ "path": "endYear", "message": "End year must be on or after start year" }] }
```

| Status | When |
|---|---|
| 400 | Body fails the zod schema (`issues[]` with dotted paths such as `events.2.text`), or a referenced id does not exist (`issues[]` points at the field, for example `participants.1` → `Unknown person "foo"`) |
| 401 | Missing, invalid or expired bearer token on `/v1/admin/*` or `/v1/auth/me`; bad credentials on login |
| 404 | Entity not found |
| 409 | Create with an id that already exists, or delete blocked by references (`references[]`, e.g. `["battles:kosovo", "reigns:<uuid>"]`) |
| 429 | Login rate limit (5 attempts / minute / IP) |
| 500 | Anything else. Message is always `"Internal error"`, and details are logged server-side only |

Where a client must branch on the reason, the body also carries `code` (`API_ERROR_CODES`), on 400 as well as 409: `suggestion_stale`, `suggestion_not_pending`, `id_taken`, `sync_running` and `source_exists` (all 409), and `source_limit` (400, a record already has 10 extra sources). The sync, source and suggestion endpoints are in `docs/wiki-sync.md`.

## Public

### `GET /v1/health`
`200 {"status":"ok"}`. Also checks the DB (`SELECT 1`), returning `503` if the DB is down.

### `GET /v1/atlas`
Returns the full `Atlas` (`{ eras, people, battles, reigns, dynasties, cities, places, images }`), in this order:

- eras by `sort`
- people by `id`
- battles by `year`, then `id`
- reigns by `sort`
- dynasties by `sort`
- cities by `id`
- places by `fromYear`, then `id`
- images by `entityType`, then `entityId`, then `role` (plain string order)

`images` are the Wikimedia Commons images the Wikipedia sync attached (`docs/wiki-sync.md`), as `AtlasImage`:

```ts
{
  entityType: "eras" | "people" | "battles" | "dynasties" | "cities" | "places";
  entityId: string;
  role: "image" | "coat-of-arms" | "flag"; // P18 or the page image / P94 / P41
  url: string;        // upload.wikimedia.org, ~960px wide (or the original when smaller)
  smallUrl: string;   // upload.wikimedia.org 250px standard thumbnail; equals url when there is none
  width: number;      // of the original: use for the aspect ratio only
  height: number;
  sourceUrl: string;  // Commons file page: the attribution link
  license: string;    // e.g. "CC BY-SA 4.0", "Public domain"
  licenseUrl: string | null;
  artist: string | null;
}
```

- At most one per (`entityType`, `entityId`, `role`), and only for records present in this response. Hidden images (`PATCH /v1/admin/media/:id`) are never included.
- Files are free-licensed, but most still require attribution: show `artist` when known, `license` linked to `licenseUrl`, and a link to `sourceUrl`.
- An entity may have no images, or only some roles.

The whole dataset is about 220 KB, and the site needs all of it (selectors work across tables), so this is one aggregate endpoint.

- Served from an in-process cache, invalidated on every admin write (content, a media hide/unhide, a wiki link change that drops images) and after a sync run that attached images, and capped at a 60 s TTL as a safety net for multi-instance deploys. The same events trigger the web revalidation webhook below.
- Headers: `Cache-Control: public, max-age=60, stale-while-revalidate=300` and a strong `ETag`. Returns `304` on `If-None-Match`.

## Auth

### `POST /v1/auth/login`
Body: `loginSchema` (`{ email, password }`). Response `200 AuthSession` (`{ accessToken, expiresAt, admin: { id, email } }`). Unknown email and wrong password return the same `401 "Invalid email or password"`, with constant-time comparison. Rate-limited.

### `GET /v1/auth/me`
Bearer required. Returns `200 AdminIdentity`.

Tokens are HS256 JWTs (`sub` = admin id, `email`) with a lifetime of `JWT_TTL_SECONDS` (default 8 h). There are no refresh tokens: when one expires, the admin user logs in again.

## Admin CRUD: `/v1/admin/{resource}`

Bearer required on every route. Each `{resource}` is one of `RESOURCES`: `eras`, `people`, `battles`, `reigns`, `dynasties`, `cities`, `places`.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/v1/admin/{resource}` | none | `200` array of the contract type, same order as in the atlas |
| GET | `/v1/admin/{resource}/:id` | none | `200` entity |
| POST | `/v1/admin/{resource}` | `<resource>CreateSchema` | `201` entity |
| PUT | `/v1/admin/{resource}/:id` | `<resource>UpdateSchema` (full replace, no `id`) | `200` entity |
| DELETE | `/v1/admin/{resource}/:id` | none | `204` |

- **Ids:** every resource has a slug id (`^[a-z0-9]+(-[a-z0-9]+)*$`). The client chooses it on create, and it is immutable after that. Reigns are the exception: their id is a server-generated UUID, and they are ordered by their unique `sort`.
- **Size:** content tables hold at most a few hundred rows, so list endpoints return everything without pagination. Revisit this if any table passes about 2,000 rows.
- **Referential checks** run in the use case on create/update and return 400 with `issues`:
  - `battle.eraId`, `reign.eraId` → era exists
  - `battle.participants[]`, `reign.rulerId`, `reign.figures[]`, `dynasty.generations[][].people[]` → person exists
  - `era.capital` → city exists
- **Delete guards** return 409 with `references`:
  - era ← battles, reigns
  - person ← battles.participants, reigns.rulerId/figures, dynasties.generations
  - city ← eras.capital
- **After every successful write**, the api:
  1. clears its atlas cache
  2. fire-and-forgets `POST {WEB_REVALIDATE_URL}` with header `x-revalidate-secret: {REVALIDATE_SECRET}` and body `{"tags":["atlas"]}`, with a 3 s timeout. Failures are logged and never fail the admin request. This is skipped when `WEB_REVALIDATE_URL` is unset.

## Web revalidation webhook (served by `apps/web`)

`POST /api/revalidate`, header `x-revalidate-secret`, body `RevalidatePayload`. The secret is compared in constant time. The handler only accepts known tags (`atlas`), calls Next's `revalidateTag`, and returns `200 {"revalidated":["atlas"]}`, or `401` on a bad secret.
