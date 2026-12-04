// What the matcher knows about a Wikipedia page and its Wikidata item.

/** A title resolved through the MediaWiki API (normalisation and redirects followed). */
export type ResolvedPage = {
  /** The title that was asked for. */
  readonly query: string;
  /** The canonical title after redirects. */
  readonly title: string;
  readonly exists: boolean;
  readonly redirected: boolean;
  /** Set when the redirect points at a section of another page, which is never an exact match. */
  readonly fragment: string | null;
  readonly disambiguation: boolean;
  readonly wikidataId: string | null;
  /** The page's lead image (file name without "File:"), from PageImages. */
  readonly pageImage: string | null;
};

export type Coordinates = { readonly lon: number; readonly lat: number };

/**
 * One value of a multi-valued image statement (P94 coat of arms, P41 flag): a state that changed
 * its emblem has one value per period, dated with P580/P582 qualifiers.
 */
export type ImageCandidate = {
  /** File name without "File:" (normalised). */
  readonly file: string;
  /** P580 / P582 qualifier years (year precision or finer); null when absent. */
  readonly startYear: number | null;
  readonly endYear: number | null;
  /** Statement rank is "preferred". */
  readonly preferred: boolean;
};

/** The handful of Wikidata statements the sync uses. Years keep only values with year precision or finer. */
export type WikidataFacts = {
  readonly id: string;
  /** P31 targets. */
  readonly instanceOf: readonly string[];
  /** P625 (Earth only). */
  readonly coordinates: Coordinates | null;
  /** P585 point in time, P580 start, P582 end. */
  readonly pointInTime: number | null;
  readonly startYear: number | null;
  readonly endYear: number | null;
  /** P569 / P570; null when unknown, imprecise (circa, decade) or disputed. */
  readonly birthYear: number | null;
  readonly deathYear: number | null;
  /** P18 file name without "File:". */
  readonly image: string | null;
  /** P94 values, non-deprecated, in statement order. */
  readonly coatsOfArms: readonly ImageCandidate[];
  /** P41 values, non-deprecated, in statement order. */
  readonly flags: readonly ImageCandidate[];
  /** Serbian Cyrillic label first, then Cyrillic aliases. */
  readonly cyrillicNames: readonly string[];
};
