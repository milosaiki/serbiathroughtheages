---
name: Srbija kroz vekove
description: An interactive atlas of Serbian statehood, where every era retints the page like a new ink in the same chronicle.
colors:
  night-vellum: "#0b1736"
  panel-indigo: "#0f1e44"
  stage-lapis: "#17295c"
  parchment: "#f4eedc"
  parchment-body: "#d2cbb8"
  parchment-muted: "#b5ae9c"
  parchment-dim: "#9e9886"
  gilt: "#ebd39a"
  gilt-bright: "#ffe7b0"
  ochre-seal: "#e0a73a"
  ochre-seal-bright: "#f0ba50"
  realm-fill: "#e0a73a"
  realm-line: "#fff3c4"
  victory-green: "#a7dca0"
  defeat-rose: "#f39a80"
typography:
  display:
    fontFamily: "Prata, Georgia, serif"
    fontSize: "clamp(44px, 5.6vw, 84px)"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "0em"
  headline:
    fontFamily: "Prata, Georgia, serif"
    fontSize: "clamp(34px, 3.8vw, 50px)"
    fontWeight: 400
    lineHeight: 1.02
  title:
    fontFamily: "Prata, Georgia, serif"
    fontSize: "clamp(28px, 2.8vw, 36px)"
    fontWeight: 400
    lineHeight: 1.05
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Spectral SC, Georgia, serif"
    fontSize: "12px"
    fontWeight: 500
    letterSpacing: "0.2em"
  numeral:
    fontFamily: "Spectral SC, Georgia, serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.04em"
rounded:
  square: "2px"
  seal: "99px"
spacing:
  gutter: "clamp(16px, 4vw, 56px)"
  step: "28px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.ochre-seal}"
    textColor: "{colors.night-vellum}"
    typography: "{typography.label}"
    rounded: "{rounded.square}"
    padding: "0 14px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ochre-seal-bright}"
  button-ghost:
    textColor: "{colors.parchment}"
    typography: "{typography.label}"
    rounded: "{rounded.square}"
    padding: "0 14px"
    height: "44px"
  chip-filter:
    textColor: "{colors.parchment-dim}"
    typography: "{typography.label}"
    height: "40px"
  chip-filter-active:
    textColor: "{colors.parchment}"
  nav-link:
    textColor: "{colors.parchment-muted}"
    typography: "{typography.label}"
    height: "44px"
  medallion:
    textColor: "{colors.parchment}"
    rounded: "{rounded.seal}"
    size: "64px"
---

# Design System: Srbija kroz vekove

## Overview

**Creative North Star: "The Illuminated Chronicle"**

One manuscript, eight hundred and sixty years long, that changes its ink at every era. Night-blue vellum carries gilt lettering, ochre seals and fine rubrication rules. When a reign changes era, the whole page re-inks: the palette, the background texture, the ornament of the rules and the filter on the relief map all cross-fade together, so the reader feels the period before they read its name. The map is the illumination; the reign column is the text block beside it.

This is a reading-and-exploring surface (Read with an Experience heart): structure serves comprehension first, and the one authored spectacle is the map re-drawing its borders as you scroll.

**Key Characteristics:**
- Dark, warm-on-cool: parchment and gilt type on a deep vellum ground, never pure white on black.
- Period tones, not themes: each era (`medieval`, `ottoman`, `principality`, `great-war`, `royal-yugoslav`, `socialist`, `federal`, `republic`) overrides the same tokens on `:root[data-tone]`, and registered `@property` colors let them animate.
- Heraldry as content: coats of arms come from Wikimedia Commons with a credit line, or are drawn as SVG emblems when an image is missing or fails.
- Engraved and exact controls: square corners, hairline borders, small-caps labels.

## Colors

The default (medieval) tone is listed in the frontmatter. Every other tone overrides the same token names, so components only ever reference roles, never hex.

### Primary
- **Ochre Seal** (`--gold-deep`, #e0a73a): the accent. Solid buttons, the active era band, battle pins, the reign bar, selection. Text on it uses `--on-accent`, never a fixed color.
- **Gilt** (`--gold`, #ebd39a): links, numerals, eyebrows, rules, and the lighter end of accent gradients.

### Neutral
- **Night Vellum** (`--bg`, #0b1736), **Panel Indigo** (`--panel`), **Stage Lapis** (`--stage`): ground, drawer and map stage.
- **Parchment** ramp (`--text` → `--body` → `--muted` → `--dim`): headings, body copy, secondary copy, metadata. All four pass 4.5:1 on `--bg` in every tone.

### Semantic
- **Victory Green** (`--win`) and **Defeat Rose** (`--loss`) for battle outcomes; mixed results use Gilt.

### Named Rules
**The Re-Ink Rule.** A new color is a new token on `:root` with a value per tone. Never hard-code a hex or `rgba(235,211,154,…)` in a component; tint with `color-mix(in srgb, var(--gold) N%, transparent)` so it follows the era.

**The On-Accent Rule.** Anything drawn on `--gold-deep` takes `color: var(--on-accent)`. It defaults to `--bg`; the Socialist tone sets near-black, and the Federal and Republic tones white, because their red and blue accents fail 4.5:1 against their own ground.

## Typography

**Display Font:** Prata (Georgia fallback), one roman weight only.
**Body Font:** Manrope (system-ui fallback), 400 to 600.
**Label Font:** Spectral SC (Georgia fallback), small caps for eyebrows, numerals, years, tags and controls.

**Character:** a bookish serif for names and places, a quiet modern sans for reading, and engraved small caps for everything that labels or counts.

### Hierarchy
- **Display** (clamp 44–84px, line-height 0.95): the atlas hero and battle titles (battle titles run to 108px).
- **Headline** (clamp 34–50px): era names.
- **Title** (clamp 28–36px): reign and ruler names.
- **Body** (15–17px, line-height 1.65–1.75, max ~460–760px measure): reign text, biographies, summaries.
- **Label** (12px, 0.2em tracking, uppercase small caps): eyebrows, filters, nav, tags. Never below 11px.

### Named Rules
**The No-Fake-Italic Rule.** Prata has no italic or bold. `.disp` sets `font-synthesis: none`; emphasis in display type comes from Gilt or Ochre Seal color, never `<em>` styling.

## Layout

- Page gutter `--gutter: clamp(16px, 4vw, 56px)`; content pages cap at 1520px (battle detail 1360px, person page 760px).
- **Atlas:** a sticky era bar (`--bar-h`: 104px, 76px on phones) over a two-column grid: reign column `minmax(340px, 520px)` and a sticky full-height map. Under 900px the map stacks on top at 46vh, sticky under the era bar.
- Reign steps are at least 60vh tall, so one reign owns the reading line at a time (activation line at 62% of the viewport).
- Horizontal overflow is only ever a deliberate scroller (`.hscroll`): filter rows, dynasty tabs and the family tree.

## Elevation & Depth

Depth is atmospheric, not stacked. The map is a 3D plane with slab edges (tinted from `--stage` and `--bg`) under a perspective camera; the stage fades into `--bg` at its edges. Shadows are reserved for objects that sit on the map (pins, emblems, popovers) and the drawer: soft, offset, dark (`0 18px 40px rgba(0,0,0,.45)`), never glows. The era bar uses a 92% `--bg` backdrop with a 6px blur because content scrolls beneath it.

## Shapes

Square by default: controls and tags have a 2px radius, panels and popovers 0. Circles belong to seals only (medallions, places of interest). Diamonds (45° squares) mark battles. Rules are ornament: dashed in the medieval tone, double in the principality, solid in the 20th-century tones.

## Components

### Buttons
- **Shape:** 2px corners, 44×44px minimum, label-typography uppercase.
- **Primary** (`.ctl.solid`): Ochre Seal ground, `--on-accent` text; hover brightens to `--gold-deep-hi`.
- **Ghost** (`.ctl`): transparent with an 18% parchment hairline; hover turns the border Gilt.
- **Icons:** drawn SVG from `ui/icon/Icon.tsx` (1.8 stroke, square caps). No Unicode glyphs as icons.

### Chips and toggles
- **Filter chip** (`.chipx`): text-only small caps, `--dim` until pressed or current, then parchment with a 2px Ochre Seal underline.
- **Map toggle** (`.toggle`): a 9px box that fills with Gilt when `aria-pressed`.

### Battle row (`.brow`)
Year in Gilt numerals, name, outcome tag. On hover it nudges 8px right over an Ochre Seal wash. On phones the large variant (`.brow-lg`) drops the tag under the name.

### Navigation
Small-caps links, 44px tall; the current section is underlined by a Gilt bar that glides between links (`layoutId`).

### Era ruler (signature)
Era bands sized by duration, with a needle marking the current year. The whole ruler is one press-and-drag target (`useRulerScrub`): the band under the finger is previewed with a parchment label and committed on release. Band buttons remain the keyboard path. The active band is an Ochre Seal → Gilt gradient (solid Ochre Seal in the red tones).

### Medallion and portrait
Initials in Prata on a dynasty-colored radial seal with a gold double ring; a Commons portrait layers over it and falls back to the initials if it fails.

### Person drawer
A right-side panel (max 560px) over a 60% scrim. It is a true modal: focus moves in, Tab wraps, the page behind is inert and stops scrolling, and focus returns to the trigger.

## Do's and Don'ts

### Do:
- **Do** reference roles (`--gold`, `--on-accent`, `--dim`) and let the era tone supply the value.
- **Do** keep content visible in the server HTML; entrance motion may only start from a state the visitor can already see, or run after a client navigation.
- **Do** honour reduced motion with an alternative, not a kill switch: the camera and loops stop, color and opacity still ease.
- **Do** credit every Commons image (artist · license · source) and provide a drawn fallback.
- **Do** keep touch targets at least 44px, or make a row of slivers one scrubbable target.

### Don't:
- **Don't** hard-code hex or rgba gold in components; it will not re-ink with the era.
- **Don't** use `<em>`, `font-style: italic` or bold on Prata.
- **Don't** put `role="img"` on a container that holds buttons or links.
- **Don't** use Unicode glyphs (✕ ← → ↻) as icons.
- **Don't** set text in `--faint`-style low-contrast colors; `--dim` is the floor.
- **Don't** loop an animation forever outside a loading state.
