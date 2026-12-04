// Content types are owned by @srb/contracts (the GET /v1/atlas payload).
// Only web-specific view types are declared here.
import type { Battle } from "@srb/contracts";

export type { Atlas, AtlasImage, Battle, City, Dynasty, DynastyTree, Era, EraEvent, Generation, LonLat, MapLabel, MediaRole, Person, PeriodTone, Place, PlaceKind, Reign, Relation, SyncEntityType, Tone } from "@srb/contracts";

export type BattleRole = "fought" | "rule";

export type PersonBattle = { battle: Battle; role: BattleRole };

/** Attribution for a Wikimedia Commons file. Every URL has passed the guards in services/history/media.ts. */
export type ImageCredit = {
  artist: string | null;
  license: string;
  licenseUrl: string | null;
  /** Commons file page. */
  sourceUrl: string | null;
  /** "artist · license · Wikimedia Commons", for tooltips. */
  text: string;
  /** Screen-reader suffix for the external links, in the page language. */
  newTab: string;
};

/** A display-ready Commons image: `src` ~960px, `smallSrc` the 250px thumbnail (or `src`). */
export type ImageVM = {
  src: string;
  smallSrc: string;
  /** Width descriptors for both files; undefined when there is only one. */
  srcSet: string | undefined;
  /** Of the original file: aspect ratio only. */
  width: number;
  height: number;
  alt: string;
  credit: ImageCredit;
  /** Tooltip for a coat of arms or flag: "{alt}. Image: {credit}". */
  title: string;
  /** Tooltip for a portrait medallion: "Portrait: {credit}". */
  portraitTitle: string;
};
