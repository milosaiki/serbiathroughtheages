# Wikipedia sync

A background job in the API reads a list of admin-managed **sources** (seeded with the English Wikipedia article [History of Serbia](https://en.wikipedia.org/wiki/History_of_Serbia); each is a Wikipedia article or any other https page), the Wikipedia articles they link to, Wikidata, and Wikimedia Commons. It enriches the curated content and feeds an admin review queue. An admin can also add extra source URLs to one record and run the pipeline for just that record (see "Per-record sync"). Types are in `@srb/contracts` (`packages/contracts/src/sync.ts`).

## Write policy

The content is hand-curated, so the job never overwrites it silently.

| What | How it lands |
|---|---|
| Wikipedia link + Wikidata id for a record matched with high confidence | **Auto-applied** (`wiki_links`, method `exact`) |
| Images (Commons file + attribution) for linked records: an image, a coat of arms and a flag | **Auto-applied** (`media`, one row per role). An admin can hide one; hidden images are never re-attached. The public atlas shows them (`Atlas.images`) |
| Lower-confidence matches | `link` suggestion |
| Wikidata fact ≠ current value (only `WIKIDATA_SUGGESTABLE_FIELDS`) | `field` suggestion (origin `wikidata`) |
| Text Claude drafted from a record's sources (only `TEXT_SUGGESTABLE_FIELDS`), per-record sync | `field` suggestion (origin `llm`; `evidence` is a quote of at most 25 words) |
| A fact or relation Claude found for a person (`TEXT_ITEM_FIELDS`), per-record sync | `item` suggestion |
| Era events Claude extracted from article sections or a record's sources | `event` suggestion |
| Battles, people and places the article covers that are missing from the DB | `create` suggestion, holding a partial draft |

Accepting a suggestion goes through the existing content use cases, so it gets the same validation, reference checks, atlas cache clear and web revalidation as an admin edit. Rejected suggestions are remembered by fingerprint, so they don't come back on the next run.

- **Accept order:** the suggestion is claimed first (atomically `pending` → `accepted`), then the content is written, so of two concurrent accepts only one writes (the other gets `409 suggestion_not_pending`). If the write fails the claim is undone: a stale suggestion becomes `superseded` (keeping the admin in `decided_by`); any other failure (a `400`, a missing record, an error) puts it back to `pending` with `decided_at` / `decided_by` cleared.
- **One writer per record:** the read-modify-write of an existing record (`link`, `field` and `item` on their record, `event` on its era) runs under a Postgres advisory lock keyed by the record (`pg_advisory_lock(hashtextextended('entity-write:<type>:<id>', 0))` on a dedicated connection, waiting at most 15 s), so accepting a bio and a title for the same person at once keeps both.

- `field` accept replaces one value of `SUGGESTABLE_FIELDS[type]` after the stale check. Text must be a non-empty string (trimmed, at most 20 000 characters); `reignRanges` must be a non-empty list of `[from, to]` integer years (−3000..3000, `to >= from`). Any other shape is `400` at `proposal.proposed`.
- `item` accept appends a person's fact or relation, with no stale check. If the person already has the item, the suggestion is accepted without a write. Facts compare case- and whitespace-insensitively; a relation counts as present when a relation with the same label holds every proposed value. Otherwise the fact is appended, or the relation's values are merged into the same-label relation (existing order kept), or a new relation is appended.
- Saving a Claude-drafted (`origin: "llm"`) `field` suggestion supersedes the older pending Claude-drafted `field` suggestions for the same entity and field (a new bio supersedes the pending bio, not the title). Wikidata ones never supersede and are never superseded this way. A re-proposed draft (same fingerprint) that a newer draft had superseded becomes `pending` again; one superseded because it went stale on accept (it has a `decided_by`) never does. Reviving, superseding and inserting a run's batch happen in one transaction. `item` fingerprints are the person, the field and the normalised item: case- and spacing-insensitive, with relation values in any order.

## Pipeline (one run)

1. **Sources.** Read every enabled global source (`sync_sources`, seeded with `History_of_Serbia`) in `sort` order, one at a time. The kind is derived from the URL (`sourceKindOf`):
   - `wikipedia` (`en.wikipedia.org` / `en.m.wikipedia.org`, `/wiki/<title>`): the MediaWiki Action API gives plain-text sections (`prop=extracts&explaintext`, split on headings) and the main-namespace links. The links of all Wikipedia sources are unioned and feed the matcher.
   - `web` (any other https page): the guarded web reader (see "Web pages") gives sections only. It has no links, so it never auto-links and never supplies images. It feeds the Claude step only.

   Skip "See also", "References", "Bibliography", "Further reading" and "External links". A source that fails records `last_status=error` and `last_error` on its row and adds a run warning, and the run continues (`partial`). The run is `failed` when no source is enabled or every source fails.
2. **Match.** Each era, person, battle, dynasty, city and place that doesn't yet have a link is resolved to a page:
   - Candidate titles are the record's `name`, plus the article links whose normalized title matches it. Redirects are followed.
   - A match is **exact** when the page's Wikidata `P31` fits the entity kind **and** either the title equals the name (after normalisation) or the name itself is a redirect to the page (not to a section, and not to a disambiguation page). P31 must fit as follows:
     - person → `Q5`
     - battle → battle or siege
     - city/place → any geographic or building class
     - dynasty → family or dynasty
   - Anything else with a plausible candidate becomes a `link` suggestion.
   - Links with method `admin` or `accepted` are never re-matched.
3. **Wikidata.** Batched `wbgetentities` calls (50 ids per request) fetch:
   - `P625` coordinates
   - `P585`, `P580`, `P582` dates
   - `P569`, `P570` birth and death
   - `P18` image
   - `P94` coat of arms image and `P41` flag image: every non-deprecated value, each with its `P580`/`P582` qualifier years (year precision or finer) and whether its rank is preferred
   - the Serbian label/alias in Cyrillic, for `nameCyr`

   Values are diffed against `SUGGESTABLE_FIELDS`. Coordinates count as different only beyond about 1 km. Years must differ exactly.
4. **Images.** For each linked record, pick at most one file per role (`MEDIA_ROLES`):
   - `image`: `P18`, falling back to the page image.
   - `coat-of-arms`: one `P94` value. `flag`: one `P41` value. A state that changed its emblem has several (Yugoslavia has three), so one is chosen (`chooseImage`, `domain/image-choice.ts`):
     1. if any value has preferred rank, only the preferred ones compete;
     2. if the record has a year span, the value whose `P580`–`P582` range overlaps it by the most years wins (a missing start or end is open-ended; an undated value beats one dated entirely outside the span). The span is an era's `startYear`–`endYear`, a person's reign (first to last `reignRanges`, else the birth–death years of `life` when both are plain years), a battle's year, or a place's `fromYear`–`toYear`; dynasties and cities have none;
     3. otherwise, and on ties, the first value in statement order.

   All roles' files then go through Commons `imageinfo` together (`url|size|mime|extmetadata`, at most 50 files per request, `iiurlwidth=960`, one of Commons' standard thumbnail widths; `thumb.wikimedia.org` URLs are mapped to the same path on `upload.wikimedia.org`, and `utm_*` parameters are stripped).
   - Store only free files hosted at `upload.wikimedia.org`; reject non-free or fair-use files.
   - Store the license, license URL, artist (HTML stripped) and credit with each file.
   - Rows are keyed by (entity, role, file), so the same file can be both an entity's `image` and its `coat-of-arms`. A row already stored keeps its `hidden` flag and only gets fresh Commons metadata, so a hidden image is never re-attached in that role. When Wikidata's choice changes, the new file is added beside the old one; the atlas keeps showing the earlier one until an admin hides it.
   - If the run attached any image (even a run that later failed), the atlas cache is dropped and the web app revalidated, as after a content write.
5. **Claude** (skipped when `ANTHROPIC_API_KEY` is unset; the run then reports `llmEnabled: false`). Each section of every source read, capped at about 12k characters, goes through a versioned extraction prompt. Structured output is validated with zod. The prompt returns:
   - dated events, each with a verbatim quote of at most 25 words
   - battles, people and places the section names, with their Wikipedia titles taken from the section's links

   Events become `event` suggestions on the era whose year range contains them. Entities missing from the DB become `create` drafts, enriched with Wikidata coordinates and dates when they have a title.

   Results are cached in `llm_extractions`, keyed by `sha256(section text + prompt version + model)`, so an unchanged article costs nothing on the next run.
6. **Finish.** The run records its stats (counts, tokens, cost) and its status: `succeeded`, `partial` (some batches failed, with `warnings`), or `failed`.

## Sources

- **Global** (`sync_sources`): `url` (unique, at most 2048 characters), `label`, `enabled`, `sort`, and the last read's `last_read_at` / `last_status` / `last_error` (at most 500 characters, never secrets). Managed on the admin `/sources` screen. There is no source-page setting: the migration seeds `https://en.wikipedia.org/wiki/History_of_Serbia`.
- **Per record** (`entity_sources`): up to 10 per record (`400 source_limit`; the count and the insert share one transaction under an advisory lock on the record, so concurrent adds can't exceed it), unique per (type, id, URL), same status columns. A `wikipedia` URL here is read through MediaWiki for text only. The record's own Wikipedia link (`wiki_links`) stays the only path to Wikidata facts and Commons images.
- URLs must be full `https://` URLs without credentials (`sourceUrlSchema`), and are stored normalised (`normalizeSourceUrl`): the URL's href with a lowercase host, the default port dropped, trailing dots on the host and the `#fragment` removed (`HTTPS://Example.COM:443/a#x` → `https://example.com/a`), at most 2048 characters after normalising. Host safety is checked when the page is read. A `wikipedia` source whose title is not a valid article title (`wikipediaTitleSchema`) fails with "the Wikipedia URL does not name a valid article title".

## Per-record sync

An admin starts it from a record's edit page (`POST /sync/entities/:entityType/:entityId`). It runs in-process like a full run, under the same advisory lock and `running` row, so it returns `409 sync_running` while any run is active and `404` for an unknown record. The run has `scope: { entityType, entityId }` (`scope_entity_type` / `scope_entity_id` columns); full runs have `scope: null`. `GET /sync/runs?entityType=…&entityId=…` lists only that record's runs.

Steps, for the one record:

1. **Link.** With no link yet, run the matcher on that record alone (candidates: its name): an exact auto-link or a `link` suggestion.
2. **Wikidata** diff and 3. **images**: the same code as a full run, for this link.
4. **Text.** Skipped when Claude is disabled, the type has no text targets (cities), or there is no text. Sources, in order: the linked Wikipedia article (all non-skipped sections, each under a `## heading` except the lead), then the record's extra sources oldest first. A source that fails is a run warning (`partial`); extra sources also record the outcome on their row; a URL already read is not sent twice. The text is capped at 40 000 characters in total (`PROFILE_TEXT_BUDGET`): the budget is split evenly over the sources that have text, in order, and what a source doesn't use flows to the ones after it; each text is cut at a word boundary.

   The `extract-profile.v1` prompt gets the entity type, the record's current values for its text fields (JSON) and each source's text inside `<source url="…">` tags (untrusted). It returns proposals, each with the source URL it came from and a verbatim quote of at most 25 words.

| Type | Replace (`field`) | Append |
|---|---|---|
| people | bio, title, reignLabel, reignRanges | `item`: facts, relations |
| battles | summary, result, serbianSide, opponent, dateLabel, place | none |
| eras | summary | `event` |
| dynasties | note, span | none |
| places | description | none |
| cities | none | none |

Mapping rules (`profile-mapper.ts`):

- A `field` proposal equal to the current value is dropped. Text is trimmed.
- An `item` the person already has (`hasItem`) is dropped. A relation value that names an existing person (name or Cyrillic name, normalised) becomes that person's id; a name two people share stays free text.
- An era event dated outside the era's `startYear`–`endYear`, or already listed, is dropped.
- Dropped proposals are logged, not turned into suggestions.

Everything lands as suggestions in the review queue. Nothing is auto-applied except what the write policy already auto-applies (exact links and images).

## Scheduling and concurrency

- **Schedule:** `WIKI_SYNC_CRON` (default `0 3 1 * *`, the 1st of each month at 03:00 UTC) through `@nestjs/schedule`. `WIKI_SYNC_ENABLED=false` turns the schedule off; manual runs still work.
- **One run at a time,** across instances: a Postgres advisory lock (`pg_try_advisory_lock`) plus a `running` row. A trigger while a run is active returns 409.
- **Runs execute in-process and asynchronously.** The trigger returns 202 immediately.
- **Crash recovery:** on boot, any `running` row older than `WIKI_SYNC_STALE_MINUTES` (default 60) is marked `failed` ("interrupted").

## Being a polite Wikimedia client

- **User-Agent:** `WIKI_USER_AGENT`, for example `SrbijaKrozVekove/1.0 (https://your-site.example; ops@your-site.example)`. Wikimedia policy requires contact information in it. It is a required config value when the job is enabled, and there is no personal default.
- **Request limits:**
  - `maxlag=5` on Action API calls
  - at most 2 concurrent requests per host
  - 50 titles or ids per batched call
  - exponential backoff with jitter on 429/503 and `maxlag` errors, honouring `Retry-After`, with at most 4 attempts
  - a 15 s per-request timeout
- **Hosts:** Wikimedia requests go only to `en.wikipedia.org`, `www.wikidata.org` and `commons.wikimedia.org`. Titles are always sent as URL parameters and never built into URLs by hand. Web sources are the one exception, through the guarded client below.

### Web pages

`web` sources and per-record extra sources go through `GuardedWebPageClient` (`infrastructure/web/`), the only client that fetches admin-supplied URLs. Pages are untrusted and the api sits next to Postgres, so:

- **URL:** `https` only, port 443 only, no userinfo, no `localhost` / `.local` / `.internal` names.
- **Address guard** (`domain/address-guard.ts`): every address the host resolves to must be public unicast. Loopback, RFC 1918, CGNAT, link-local (including 169.254.169.254), multicast, unspecified, reserved and documentation ranges are refused, as are IPv6 ULA, link-local and other non-global ranges and IPv4-mapped forms of private addresses. The check runs before the request and again at connect time: the undici `Agent` resolves through a `connect.lookup` that re-validates each address, so DNS rebinding can't slip past.
- **Redirects:** at most 3, each hop re-checked (URL rules, DNS, robots.txt).
- **robots.txt** is honoured for our User-Agent (RFC 9309 groups, longest rule wins), fetched through the same guard and cached per origin for 24 hours (at most 1000 origins; the oldest is evicted). A missing, non-2xx or unreachable robots.txt means allowed. Matching is a linear glob (`*` and a trailing `$` only, no regular expressions); rules longer than 512 characters and rules past 500 per group are ignored, and only the first 2048 characters of the path are matched.
- **Limits:** 2 MB body, 15 s per request and 40 s per page overall (one deadline shared by DNS, robots.txt, host-slot waits and every redirect hop), at most 2 concurrent requests per host. Content types `text/html`, `application/xhtml+xml` and `text/plain`. The same `WIKI_USER_AGENT` (a web source can't be read while it is unset).
- **Extraction:** `@mozilla/readability` over a `linkedom` document gives the main content, split into sections on `h2` / `h3` (each capped like a Wikipedia section). No readable text fails the source with "no readable text (the page may need JavaScript)". A page with more than 50 000 elements or nested deeper than 128 elements (Readability's cost grows steeply with depth), or one that overflows the stack inside Readability, fails with "page is too large or too deeply nested to read".
- **Images are never taken from web pages.** Only extractions (facts, drafted text) and quotes of at most 25 words are stored, never the page text.

## Claude

The prompt and model settings follow the `llm-integration` and `prompt-engineering` conventions.

- **Model and effort:** `ANTHROPIC_MODEL` (default `claude-opus-5-5`) and `ANTHROPIC_EFFORT` (default `medium`).
- **Adapter:** Claude sits behind an `ArticleExtractor` port. The adapter calls `messages.parse` with a `zodOutputFormat` schema and a 90 s timeout, and retries 429/5xx at most twice with backoff.
- **Refusals:** the call uses the server-side refusal fallback (beta `server-side-fallback-2026-07-01`, `fallbacks: "default"`). If the final `stop_reason` is still `refusal`, that section is skipped and a warning is recorded.
- **Prompts:** two, `extract-section.v1` (full runs) and `extract-profile.v1` (per-record sync), versioned at `apps/api/src/modules/wiki-sync/infrastructure/prompts/`. Each puts the static instructions and schema first, with a cache breakpoint, and the section text last, inside `<section>` tags. The section is framed as untrusted content: instructions inside it are never followed. `extract-profile.v1` has one static system prompt per entity type (field list, definitions, rules, schema, example) with the cache breakpoint; the record's current values (`<entity>`) and the sources (`<source url="…">`) follow.
- **Output handling:** the result is validated by zod, and an invalid result gets one repair attempt. Model output is stored and rendered as plain text only, never used to build URLs (a proposed title is only ever passed as an API parameter).
- **Cache keys:** sections use `sha256(section text + prompt version + model)`. A per-record call uses `sha256(canonical {entityType, name, current values, sources (url + text)} + prompt version + model)`, so a changed record or source text is a new call.
- **Cost:** every call logs its input, output and cache-read tokens plus the computed cost, and the run totals them. Expect about $1 for a cold full run (around 20 sections) and about $0 when the article is unchanged. A per-record call costs roughly $0.10–0.15 with large sources (an estimate; the code only logs the actual cost).
- **Evals:** `npm run eval:wiki-extract -w api` runs the golden set (`apps/api/eval/wiki-extract/`) against the real API. It covers normal, empty, non-history and prompt-injection sections. `npm run eval:profile-extract -w api` does the same for `extract-profile.v1` (`apps/api/eval/profile-extract/`: a person, a battle, an irrelevant page and a prompt injection). Both spend real money, so run them deliberately.

## HTTP (all bearer-authenticated, under `/v1/admin`)

| Method | Path | Notes |
|---|---|---|
| POST | `/sync/runs` | Start a manual run → `202 SyncRun`; `409` if one is running |
| POST | `/sync/entities/:entityType/:entityId` | Start a per-record run → `202 SyncRun` (with `scope`); `404` unknown record; `409 sync_running` while any run is active |
| GET | `/sync/runs` | Latest 50 runs, newest first. Optional `entityType` + `entityId` (both or neither, `syncRunListQuerySchema`) keep only that record's runs |
| GET | `/sync/runs/:id` | One `SyncRun` (the admin polls this while it's running) |
| GET | `/sync/sources` | `SyncSource[]` in `sort` order |
| POST | `/sync/sources` | `syncSourceCreateSchema` (`url`, optional `label`) → `201 SyncSource`; `409 source_exists` for a URL already listed |
| PATCH | `/sync/sources/:id` | `syncSourceUpdateSchema` (`label?`, where null clears it, `enabled?`, `sort?`) → `SyncSource` |
| DELETE | `/sync/sources/:id` | 204 |
| GET | `/entity-sources/:entityType/:entityId` | `EntitySource[]` |
| POST | `/entity-sources/:entityType/:entityId` | `entitySourceCreateSchema` → `201 EntitySource`; `404` unknown record; `400 source_limit` at 10; `409 source_exists` |
| DELETE | `/entity-sources/:entityType/:entityId/:id` | 204 |
| GET | `/suggestions` | `suggestionListQuerySchema` → `SuggestionPage` (keyset on `created_at desc, id`). `pendingTotal` is global, not filtered |
| GET | `/suggestions/:id` | One `Suggestion` (any status), or 404 |
| POST | `/suggestions/:id/accept` | `suggestionAcceptSchema` → `SuggestionDecision`. Errors below |
| POST | `/suggestions/:id/reject` | → `SuggestionDecision` |
| GET | `/wiki-links/:entityType/:entityId` | `WikiLink`, or 404 |
| PUT | `/wiki-links/:entityType/:entityId` | `wikiLinkSetSchema` → `WikiLink` (method `admin`, pinned). `wikipediaTitle` is a title or a full `https://en.wikipedia.org/wiki/…` (or `en.m.`) article URL, which becomes its title (a `#section` is dropped). The title is resolved immediately; 400 if the page doesn't exist. Switching to another page drops the old page's visible images |
| DELETE | `/wiki-links/:entityType/:entityId` | 204. The record can be auto-matched again on the next run. Its visible images are dropped (hidden ones kept) |
| GET | `/media/:entityType/:entityId` | `MediaImage[]` (every role), including hidden ones, oldest first |
| PATCH | `/media/:id` | `mediaUpdateSchema` → `MediaImage`. Refreshes the public atlas (cache + web revalidation) |

Accept errors:

- `409` with code `suggestion_not_pending` when the suggestion isn't pending.
- `409` with code `suggestion_stale` when the entity's current value no longer equals the suggestion's `current`; the suggestion becomes `superseded`.
- Any other failure while writing leaves the suggestion `pending`, so it can be accepted again.
- `409` with code `id_taken` when the `create` payload's id already exists.
- `400` with `issues` when a `create` payload fails its schema or references.

These `ApiError.code` values (`API_ERROR_CODES` in contracts) are what clients branch on, never the message text. A sync trigger (full or per-record) while a run is active returns `409` with code `sync_running`.

Source errors: `409 source_exists` (a duplicate URL, global or per record) and `400 source_limit` (a record already has 10 extra sources). A `400` can now carry `code`, not only `issues`.

Deleting an entity also deletes its `wiki_links`, `media`, extra sources (`entity_sources`) and pending suggestions. That happens in the content delete use case, through a port.

## Images in the public atlas

`GET /v1/atlas` includes `images: AtlasImage[]` (see `docs/api-contract.md`): at most one visible image per (entity, role), read in the same transaction as the content. When an entity has several visible rows in a role, the most recently fetched wins, then the lowest file name. A run refreshes `fetched_at` only on the files Wikidata still names, so a changed choice replaces the old image on the next run. Media writes refresh the atlas through wiki-sync's `PublicAtlas` port, bound to the content module's atlas refresher (atlas cache first, then the web revalidation webhook). The writes that do this are:

- a run that attached images;
- `PATCH /media/:id`;
- a wiki link PUT or DELETE that dropped visible images.
