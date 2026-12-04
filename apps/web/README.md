# web — Srbija kroz vekove public site

The public, scroll-driven atlas of Serbian statehood, from Raška (1166) to today. It shows a full-height 3D map whose real borders morph era by era, battle pins and places of interest for every reign, a visual tone and heraldry for each period, plus battle pages, ruler profiles and dynasty trees.

This is the `apps/web` workspace of the monorepo (see the root `CLAUDE.md`). It is read-only: all content comes from the api (`GET /v1/atlas`), and editors change it in `apps/admin`.

**Stack:** Next.js 16 (App Router, React 19), TypeScript, Motion for React, Zustand, self-hosted fonts (Prata, Manrope, Spectral SC via Fontsource). Content types come from `@srb/contracts`.

## Running

From the repo root:

```bash
npm run db:setup      # once: postgres + migrations + seed
npm run dev           # api :4000, web :3000, admin :3001
```

Or just this app, against an api that is already running:

```bash
cp apps/web/.env.example apps/web/.env.local   # then set API_URL and REVALIDATE_SECRET
npm run dev -w web                             # http://localhost:3000
```

| Variable | Default | Purpose |
|---|---|---|
| `API_URL` | required | Base URL of the api, e.g. `http://localhost:4000`. Read on the server only. |
| `REVALIDATE_SECRET` | unset | Shared with the api. If it is unset, the webhook returns `503`. |
| `CONTENT_REVALIDATE_SECONDS` | `3600` | Lifetime of the cached atlas fetch, which is also each page's ISR interval. |

All env access goes through `src/services/config/serverConfig.ts`.

## How content is loaded and refreshed

- `getAtlas()` (`src/services/history/historyService.ts`) is server-only. It is wrapped in React `cache` and fetches `${API_URL}/v1/atlas` into the Next data cache with `revalidate: CONTENT_REVALIDATE_SECONDS` and the tag `atlas`. On a non-2xx response or a network failure it throws `ContentLoadError`, which names the URL and the status.
- Pages are statically prerendered (`generateStaticParams` covers every battle, person and dynasty), and the root layout loads the atlas too. **`next build` therefore needs the api reachable at `API_URL`.** If it isn't, the build fails with a `ContentLoadError`.
- After every admin write, the api calls `POST /api/revalidate` with the header `x-revalidate-secret` and the body `{"tags":["atlas"]}`. The handler checks the secret in constant time, accepts only known tags, and calls `revalidateTag("atlas", { expire: 0 })`, so the next request to each page re-fetches the atlas instead of serving stale content. Responses: `200 {"revalidated":["atlas"]}`, `401` for a bad secret, `400` for a bad body, `503` if the secret is not configured.

## Content model

These are the `Atlas` shapes from `@srb/contracts`:

| Collection | What it holds |
|---|---|
| `eras` | eras with summary, key events, neighbour labels, the border ring (`[[lon, lat], …]`; null means no Serbian state) and an optional `kosovo` ring for the dashed layer |
| `reigns` | scroll steps, one per ruler period (or a titled period with no ruler), each with a period `tone` |
| `people` | rulers and key figures: Cyrillic name, bio, facts, relations, reign year ranges |
| `battles` | battles with coordinates, participants, sides, result and summary |
| `dynasties` | family trees as generations of `{from, people[]}` groups |
| `cities` | map cities; an era's `capital` points here (shown with a crown) |
| `places` | places of interest (monasteries, fortresses, mines, uprising sites, memorials), each visible between `fromYear` and `toYear` |

A person's battle list combines the battles they **fought in** (`battle.participants`) and the battles fought **under their rule** (the year falls inside `person.reignRanges`, unless `battle.notUnderRule` is set).

## Period tones

Each reign has a `tone` that re-themes the whole app. Colours animate between periods through registered CSS custom properties, and the heraldry changes in the header, the map and the era headings:

| Tone | Period | Emblem |
|---|---|---|
| `medieval` | Raška → Despotate | Nemanjić double-headed eagle |
| `ottoman` | 1459–1804 | Serbian cross with firesteels |
| `principality` | 1804–1912 | Crowned shield with the Serbian cross |
| `great-war` | 1912–1918 | Kingdom of Serbia eagle |
| `royal-yugoslav` | 1918–1941 | Karađorđević royal eagle |
| `socialist` | 1941–1992 | Star and torches |
| `federal` | 1992–2006 | Uncrowned eagle of FR Yugoslavia and the State Union, with a quartered shield |
| `republic` | 2006–today | Republic of Serbia coat of arms |

The emblems are simplified, hand-drawn SVG interpretations (`src/ui/emblem/Emblem.tsx`), not official artwork.

## Project layout

```
src/app/              routes (thin): /, /battles, /battles/[id], /dynasties/[id], /people/[id]
src/app/api/revalidate  revalidation webhook (route handler)
src/components/       stateful client components (atlas, battle filter, person drawer, nav)
src/ui/               stateless presentation, mirrors components/
src/services/         atlas API client, env config, revalidation logic, selectors, geometry
src/hooks/            scroll tracking, border tween, autoplay
src/store/            Zustand stores (person drawer, tone)
src/types/            re-exports of @srb/contracts plus web-only view types
src/data/geo.json     static map geometry (coasts, rivers, modern borders), not editable content
public/relief.jpg     NASA Blue Marble shaded relief, reprojected to the map grid
scripts/geo/          Python builders for the era border rings and relief layers
```

## Scripts

`npm run dev -w web` · `npm run build -w web` · `npm run start -w web` · `npm run typecheck -w web` · `npm test -w web` (Vitest; the selector tests use `@srb/seed/atlas.json` as the fixture)

## Credits and caveats

- Relief: NASA Blue Marble (public domain). Coastlines, rivers, lakes and modern borders: Natural Earth (public domain).
- Borders: each era shows the state at its fullest extent, in the year listed below. The rings are stored in `era.border`, so a historian can replace any era through the admin panel.

  | Era | Border shown | Source |
  |---|---|---|
  | Raška | 1196, Stefan Nemanja's abdication | reconstruction after *Srbsko XII* and *Država Stefana Nemanje* (Wikimedia Commons) |
  | Kingdom | about 1265, under Uroš I | reconstruction after *Kingdom of Serbia at the end of the XIII century* (Commons) and Shepherd's 1911 atlas |
  | Expansion | about 1300, Milutin's conquests and Dragutin's northern realm | reconstruction after the same Commons map and Stanojević's map of Dragutin's lands |
  | Empire | 1355, Dušan's death | reconstruction after *Serbian Empire 1355 CE* (Commons) and the University of Belgrade map of 1922 |
  | Moravian Serbia | 1389, Prince Lazar's realm | reconstruction after *Moravian Serbia* and *Central Balkans 1373–1395* (Commons) |
  | Despotate | 1422, under Stefan Lazarević | reconstruction after *The Serbian Despotate in 1422* (Commons) |
  | Revolution | 1833 | OpenHistoricalMap relation 2952970 |
  | Principality | 1878, Congress of Berlin | OpenHistoricalMap relation 2692716 |
  | Wars | 1913, Treaty of Bucharest | OpenHistoricalMap relation 2746681 |
  | Yugoslavia | 1954–1991, mainland only | OpenHistoricalMap relation 2957466 |
  | FR Yugoslavia | 1992–1999, Serbia and Montenegro | OpenHistoricalMap relation 2692988 |
  | Serbia & Montenegro | 1999–2006, the same border; Kosovo dashed | OpenHistoricalMap relations 2692988 and 2694626 |
  | Today | Serbia from 2006, drawn including Kosovo; Kosovo dashed | OpenHistoricalMap relations 2692989 and 2694626 |

  The dashed Kosovo layer is a second ring, `era.kosovo`, shown from June 1999, when the province passed under UN administration. It follows the province line of 1990–2008, and where that line is also the state border it reuses the state ring's own points. The caption under the map changes with the year: UN administration until 2008, the disputed declaration of independence after (`src/services/history/kosovo.ts`).

  From 1833 onwards the lines are surveyed treaty borders taken from OpenHistoricalMap (CC0). Medieval borders were never surveyed, so every map of them is a reconstruction. Ours start from a coarse outline read off the cited map and are then snapped to modern municipality boundaries (geoBoundaries), which follow the same ridgelines and rivers: a municipality is inside when at least half of it lies within the outline. Dubrovnik, Thessaloniki, Durrës and the Venetian coast towns are left out by name. Coastlines come from Natural Earth. One ring per era means a reign can show a border the state reached only later in that era (the Principality step for 1839–1858 already shows the 1878 border).

  To rebuild the rings (Python with shapely; add Pillow for `--preview`):

  ```bash
  python apps/web/scripts/geo/fetch_sources.py <data-dir>          # downloads about 25 MB of open data
  python apps/web/scripts/geo/build_era_borders.py <data-dir> --preview <dir> --write-seed
  ```

  `--write-seed` updates `era.border` and `era.kosovo` in `packages/seed/atlas.json`. A database that is already seeded keeps its old rings until they are saved again through the admin panel or the seed is re-run.
