# admin: content CMS for Srbija kroz vekove

Next.js 16 (App Router, Server Actions) on port **3001**. It edits the seven content tables through the api (`docs/api-contract.md`) and never talks to the database.

```bash
cp .env.example .env.local   # API_URL, PUBLIC_SITE_URL
npm run dev -w admin         # http://localhost:3001
npm run typecheck -w admin   # next typegen && tsc
npm test -w admin            # vitest: form parsers, ApiError parsing, session helpers, sync helpers
npm run build -w admin       # does not need the api: every page is dynamic
```

| Variable | Default | Used for |
|---|---|---|
| `API_URL` | `http://localhost:4000` | All api calls (server only) |
| `PUBLIC_SITE_URL` | `http://localhost:3000` | "View on site" and "Open public site" links |

## How it works

- **Server-only api access.** Server Components and Server Actions call the api through `src/services/api/client.ts`. The JWT sits in the httpOnly cookie `srb_admin_session` (SameSite=Lax, Secure in production, Max-Age from `expiresAt`) and never reaches client JavaScript. Note that `next start` sets the cookie as Secure, so serve production over HTTPS. Browsers accept it on `http://localhost`.
- **Auth.** `src/proxy.ts` only checks that the cookie exists and redirects to `/login?next=…`. The api's 401 is the real check. On a 401, the client clears the cookie and redirects to `/login?expired=1&next=…`. Server Actions clear the cookie directly. Server Components can't clear cookies, so they go through `/session/expired` first.
- **Mutations.** `src/services/actions/resources.ts` handles saves and deletes:
  1. Parse the form (`src/services/forms/<resource>.ts`).
  2. Validate it with the shared `*CreateSchema` / `*UpdateSchema` from `@srb/contracts`.
  3. Call the api.
  4. Map zod issues and api `issues[]` onto the same dotted field paths.
  5. When a delete returns 409, turn its `references` into labelled links.
- **Form parsing.** Inputs are named by the same dotted paths the schemas report (`events.2.text`, `generations.0.1.people.3`). The `fields.ts` readers convert input as follows:
  - Blank optional text and references become `null`.
  - Numbers are coerced; blank becomes "Required" and garbage becomes "Enter a number".
  - Checkboxes become booleans.
  - Repeater rows are compacted in display order.
  - Ring JSON is parsed, with a `.clear` switch that saves `null`.
- **Structure.** Follows the `react-nextjs-rn` split:
  - `src/app`: thin routes.
  - `src/components`: client islands, which are the forms, repeaters, ring field, list filter, delete confirmation and shell.
  - `src/ui`: stateless views with `.Loading` / `.Empty` / `.Error` variants.
  - `src/services`: no React.

## Routes

| Path | What |
|---|---|
| `/login` | Sign in, inline errors, 429 message, redirect to `next` |
| `/` | Count per table, public-site link |
| `/[resource]` | Table with client-side filter (`eras`, `people`, `battles`, `reigns`, `dynasties`, `cities`, `places`) |
| `/[resource]/new` | Create form. The slug id is entered here, except for reigns, whose id the server assigns. `?fromSuggestion=<id>` (people, battles, places) prefills it from a `create` suggestion and submits through `POST /suggestions/:id/accept` |
| `/[resource]/[id]` | Edit form plus inline two-step delete. All but reigns also get the Wikipedia panel (link, images, pending suggestions) |
| `/sync` | Wikipedia sync runs, "Sync now", live refresh every 3 s while a run is running |
| `/sync/[id]` | One run: stats, warnings, link to its suggestions |
| `/suggestions` | Review queue. Filters (`status`, `kind`, `entityType`, `entityId`, `runId`) and the keyset `cursor` live in the URL |
| `/session/expired` | Clears the cookie, then redirects to `/login` |

## Wikipedia sync screens

Behaviour of the job and its endpoints: `docs/wiki-sync.md`. Admin side:

- **Services.** `src/services/sync/`: `api.ts` (server-only calls), `views.ts` (page loaders), `present.ts` (contract objects → view models), plus pure, tested helpers: `urls.ts` (URL guards), `geo.ts` (coordinate distance), `draft.ts` (draft → form defaults), `params.ts` (queue search params), `errors.ts` (409 stale / not pending). Actions are in `src/services/actions/sync.ts`.
- **Untrusted text.** Titles, quotes, artist and credit come from Wikipedia, Commons or Claude and are rendered as text only. `<img>` is rendered only for `https://upload.wikimedia.org`; outbound links only to `https:` on `*.wikipedia.org`, `www.wikidata.org` and `commons.wikimedia.org` (licence deeds may also link to `creativecommons.org`).
- **Not deployed yet.** A 404/501 from the sync endpoints shows a quiet "unavailable" state on every screen and hides the nav badge.
