# Sources and per-record sync — design

Date: 2026-11-15. Status: approved.

## Goal

1. Admins manage a list of **global sources** (any website URL) the sync job reads, instead of the single `WIKI_SOURCE_PAGE`.
2. On any record's edit page an admin can add **extra source URLs** (any site) next to the existing Wikipedia link.
3. A **Sync** button on any record's edit page runs the pipeline for that one record: link match, Wikidata facts, images, and Claude extraction from its Wikipedia article plus its extra sources. Everything lands as suggestions (never auto-applied, except what the current write policy already auto-applies: exact links and images).

## 1. Global sources

- Table `sync_sources`: `id uuid pk`, `url text unique` (≤ 2048), `label text null`, `enabled bool default true`, `sort int`, `created_at`, `last_read_at null`, `last_status text null` (`ok` | `error`), `last_error text null` (≤ 500, no secrets).
- Migration seeds one row: `https://en.wikipedia.org/wiki/History_of_Serbia`. The `WIKI_SOURCE_PAGE` config value is removed.
- URL kinds (derived, not stored): `wikipedia` when the host is `en.wikipedia.org` / `en.m.wikipedia.org` with a `/wiki/<title>` path, otherwise `web`.
- A full run reads every enabled source in `sort` order:
  - `wikipedia`: the current MediaWiki path (`ArticleReader`). Its article links feed the matcher.
  - `web`: the new `WebPageReader`. Feeds only the Claude step (era events, create drafts). Never auto-links, never images.
  - Matching uses the union of links from all Wikipedia sources.
  - A source that fails records `last_status=error` + `last_error`, adds a run warning, and the run continues (`partial`). If every source fails the run is `failed`.
- HTTP (bearer, `/v1/admin`): `GET /sync/sources`, `POST /sync/sources` (`syncSourceCreateSchema`: `url`, optional `label`; 409 `source_exists` on duplicate), `PATCH /sync/sources/:id` (`syncSourceUpdateSchema`: `label?`, `enabled?`, `sort?`), `DELETE /sync/sources/:id` (204).
- Admin: new "Sources" nav item and `/sources` screen: list (label, URL, kind badge, enabled toggle, last read status/error), add form, two-step delete.

## 2. Per-record sources

- Table `entity_sources`: `id uuid pk`, `entity_type`, `entity_id`, `url` (≤ 2048), `label null`, `created_at`, `last_read_at`, `last_status`, `last_error`; unique (`entity_type`, `entity_id`, `url`). At most 10 per record (400 `source_limit`).
- An `en.wikipedia.org` URL added here is read through the MediaWiki path (text only); the record's Wikipedia *link* (wiki_links) stays the only path to Wikidata facts and Commons images.
- HTTP: `GET /entity-sources/:entityType/:entityId`, `POST /entity-sources/:entityType/:entityId` (`entitySourceCreateSchema`), `DELETE /entity-sources/:entityType/:entityId/:id` (204).
- Deleting a record deletes its entity sources (existing deletion hook).
- Admin: the edit page's Wikipedia panel becomes "Sources & sync": Wikipedia link (unchanged), "Other sources" list with add/remove and last read status.

## 3. Per-record sync

- `POST /v1/admin/sync/entities/:entityType/:entityId` → `202 SyncRun`; `404` if the record doesn't exist; `409 sync_running` if any run is active (same advisory lock and `running` row as full runs).
- `sync_runs` gets `scope_entity_type`, `scope_entity_id` (both null for full runs). `SyncRun.scope: { entityType, entityId } | null`. `GET /sync/runs` accepts optional `entityType` + `entityId` filters (the panel shows the latest run for its record).
- Steps for the one record:
  1. No link yet → run the matcher on that record alone (candidates: its name) → exact auto-link or `link` suggestion.
  2. Wikidata diff (existing `SUGGESTABLE_FIELDS`).
  3. Images (existing rules).
  4. Text: the linked Wikipedia article (all non-skipped sections) + every entity source, concatenated per source, capped at 40 000 characters total (sources in order: Wikipedia link first, then entity sources oldest first; each source's text truncated to its share). Skipped when Claude is disabled or there is no text. Prompt `extract-profile.v1` receives the entity type, the record's current values for its text fields (JSON), and the source text inside `<source url="…">` tags (untrusted). It returns proposals per `TEXT_SUGGESTABLE_FIELDS[type]`, each with the source URL it came from and a verbatim quote of at most 25 words. Results are cached in `llm_extractions` keyed by `sha256(text + current values + prompt version + model)`.
- Per-type text fields (`TEXT_SUGGESTABLE_FIELDS`):

| Type | Replace (`field`) | Append (`item` / `event`) |
|---|---|---|
| people | bio, title, reignLabel, reignRanges | facts, relations |
| battles | summary, result, serbianSide, opponent, dateLabel, place | — |
| eras | summary | events (`event` kind) |
| dynasties | note, span | — |
| places | description | — |
| cities | — | — |

## 4. Suggestion model

- `field` (existing): replace, with the stale check. Now also produced from text (`origin: "llm"`, `evidence` = quote).
- New `item` kind: `ItemProposal = { field: "facts" | "relations"; item: string | { label: string; values: string[] } }`. Accepting appends the item if an equal one isn't present (no stale check). Relation values matching an existing person's name are mapped to that person's id.
- A new pending `field` suggestion for the same (entity, field) supersedes the older pending one.
- Rejected fingerprints are remembered as today.
- Accept goes through the content update use case (validation, atlas cache, revalidation).

## 5. Web reader (any website)

- `WebPageClient` (infrastructure), behind a port:
  - `https:` only, default port, no userinfo.
  - Resolve DNS; refuse loopback, private (RFC 1918), CGNAT, link-local (incl. 169.254.169.254), multicast, unspecified, IPv6 ULA/link-local and IPv4-mapped forms of those. Connect to the validated address (undici `Agent` with a `connect.lookup` that validates), so DNS rebinding can't bypass the check.
  - Every redirect (max 3) re-checked.
  - `robots.txt` honoured for our User-Agent (cached per host per run; unreachable robots.txt = allowed).
  - `Content-Type` `text/html` or `text/plain`; body cap 5 MB; 15 s timeout; same `WIKI_USER_AGENT`; at most 2 concurrent requests per host.
- `WebPageReader` (application): `@mozilla/readability` over a `linkedom` document → main content; split into sections on `h2`/`h3`; each section capped like Wikipedia sections. No readable text → source error "no readable text (the page may need JavaScript)".
- We store extractions (facts and ≤ 25-word quotes) only, never page text.

## 6. Errors and codes

New `API_ERROR_CODES`: `source_exists`, `source_limit`. Entity sync reuses `sync_running`.

## 7. Testing

- Unit: IP/host guard, redirect re-check, robots parser, HTML → sections, source kind detection, `item` accept (dedupe), field supersede, scoped run orchestration with fake clients, source failure → partial.
- Paid eval (run deliberately): `extract-profile.v1` cases — person, battle, irrelevant page, prompt injection.
- `npm run verify`.
