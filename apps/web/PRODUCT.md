# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary visitor is the curious general public: Serbs in Serbia and in the diaspora, and foreigners interested in the region. They come out of interest rather than obligation, often on a phone, and want the whole arc of Serbian statehood in one sitting: who ruled when, what the country looked like, and which battles shaped it. They are not specialists. A visitor should come away understanding the shape of eight and a half centuries without prior knowledge.

Students, teachers and history enthusiasts are welcome secondary audiences (see Product Purpose), but decisions are made for the curious newcomer first.

## Product Purpose

Srbija kroz vekove (Serbia Through the Ages) is an interactive atlas of Serbian statehood, from the Grand Principality of Raška (1166) to the Republic of Serbia today. The visitor scrolls reign by reign: the real borders redraw as each era begins, the battles of a reign rise from the map, and the places of interest of that period appear on it. Battle pages, ruler profiles and dynasty trees give depth beyond the main scroll.

It is a personal, non-commercial passion project. Success means the atlas is accurate, beautiful and shared, and over time that it reaches learners: it may later be pitched to educators or institutions. There is no revenue goal.

## Positioning

Serbian history told as one continuous, spatial chronicle: the map itself is the narrative, re-drawn era by era with real border data, rather than a text timeline with illustrations or a list of encyclopaedia articles. It is told from the Serbian perspective, openly, while staying factually accurate and sourced.

## Operating Context

- The public site (`apps/web`) is read-only. All content comes from one `GET /v1/atlas` call to the api; editors change it in the admin panel (`apps/admin`), and every edit revalidates the site immediately.
- Editors draft and refresh content with a Wikipedia-assisted sync that proposes suggestions for review, with sources tracked per record. Nothing from the sync goes live without an editor accepting it.
- Three reading languages share every page: Serbian Cyrillic at `/`, Serbian Latin at `/lat`, English at `/en`.

## Capabilities and Constraints

- **Content model:** eras (summary, key events, border ring, optional Kosovo ring), reigns (one scroll step per ruler period, each with a period tone), people (rulers and key figures, bios, reign ranges), battles (coordinates, sides, result), dynasties (family trees), cities (capitals) and places of interest (monasteries, fortresses, mines, sites, memorials) visible between years.
- **Eight period tones** re-theme the whole site as the reader moves through history: medieval (Nemanjić realm), Ottoman rule, Principality of Serbia, Kingdom of Serbia, Kingdom of Yugoslavia, Socialist Yugoslavia, Serbia and Montenegro, Republic of Serbia. Each carries its own heraldry.
- **The Ottoman gap (1459–1804)** is a period with no Serbian state, shown as such rather than skipped.
- **Kosovo** is drawn as a dashed area with an explanatory note per period; the current wording states that Serbia does not recognise its 2008 declaration of independence and that its status remains internationally disputed.
- **Languages:** Serbian Cyrillic is canonical. Latin and English follow it; when wording, length or layout conflict, the Cyrillic version wins.
- Pages are statically prerendered from the atlas, so the build needs the api reachable.

## Brand Commitments

- **Name:** Srbija kroz vekove (Cyrillic: СРБИЈА КРОЗ ВЕКОВЕ; English subtitle: Serbia through the ages).
- **Perspective:** told from the Serbian point of view, openly and without apology, but never at the cost of factual accuracy. Disputed matters are stated as Serbia's position alongside the fact of the dispute, not as settled facts in either direction.
- **Voice:** a chronicle, not a textbook. Calm, plain, confident sentences that describe what happened; no hype, no exclamation, no moralising.
- **Heraldry** is content: coats of arms are taken from Wikimedia Commons with a credit line, or drawn as emblems when an image is missing.

## Evidence on Hand

- Canonical seed content: `packages/seed/atlas.json` (eras, reigns, people, battles, dynasties, cities, places).
- Relief map imagery: `apps/web/public/relief.jpg`, `relief-1216.webp`, `relief-2432.webp`.
- Heraldry from Wikimedia Commons, credited on display.
- Per-record sources gathered through the Wikipedia sync (admin `sources` screen).

There are no testimonials, user numbers, press coverage, endorsements or institutional partnerships. Future work must not invent them, nor claim classroom adoption that has not happened.

## Product Principles

1. **Accuracy before beauty, then both.** A wrong border, date or name is a worse failure than an ugly screen. Every claim should trace back to a source an editor accepted.
2. **The map tells the story.** Spatial change across time is the product's reason to exist; text supports the map, not the reverse.
3. **Made for the newcomer.** Assume no prior knowledge; depth (battles, profiles, dynasties) is one tap away, never in the way of the overview.
4. **Cyrillic first.** Design and write for Serbian Cyrillic, then carry it into Latin and English.
5. **A Serbian voice, factually held.** Say plainly where Serbia stands; never bend a fact to do it.
