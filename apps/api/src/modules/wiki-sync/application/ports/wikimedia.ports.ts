// PORTS: the three Wikimedia APIs. Adapters go through one polite HTTP client (infrastructure/http).
// Batched methods take at most WIKIMEDIA_BATCH items; callers chunk, so a failed batch is one warning.
import type { ResolvedPage, WikidataFacts } from '../../domain/wiki-page.js';

export const WIKIMEDIA_BATCH = 50;

export type ArticleSource = {
  readonly title: string;
  /** Plain text, level-2 headings as "== Heading ==" lines (`explaintext`, `exsectionformat=wiki`). */
  readonly extract: string;
  /** Main-namespace link titles on the page. */
  readonly links: readonly string[];
  /** The parse API's section list, to fetch one section's links later. */
  readonly sections: readonly {
    readonly index: number;
    readonly level: number;
    readonly heading: string;
  }[];
};

export type PageSummary = {
  readonly title: string;
  readonly description: string | null;
  readonly extract: string | null;
};

export abstract class WikipediaClient {
  abstract getArticle(title: string): Promise<ArticleSource>;
  /** Main-namespace links of one section (parse API `section=N`). */
  abstract getSectionLinks(
    title: string,
    sectionIndex: number,
  ): Promise<string[]>;
  /** Keyed by the requested title. At most WIKIMEDIA_BATCH titles. */
  abstract resolveTitles(
    titles: readonly string[],
  ): Promise<Map<string, ResolvedPage>>;
  /** REST page summary; null when the page does not exist. */
  abstract getSummary(title: string): Promise<PageSummary | null>;
}

export abstract class WikidataClient {
  /** `wbgetentities` for at most WIKIMEDIA_BATCH ids. Missing ids are absent from the map. */
  abstract getFacts(
    ids: readonly string[],
  ): Promise<Map<string, WikidataFacts>>;
}

export type CommonsImage = {
  /** Normalised file name (no "File:", spaces). */
  readonly file: string;
  readonly descriptionUrl: string;
  readonly url: string;
  readonly thumbUrl: string | null;
  readonly width: number;
  readonly height: number;
  readonly mime: string;
  readonly licenseShortName: string | null;
  readonly licenseUrl: string | null;
  readonly nonFree: boolean;
  /** Raw HTML from extmetadata; stripped by the image collector. */
  readonly artistHtml: string | null;
  readonly creditHtml: string | null;
};

export abstract class CommonsClient {
  /** `imageinfo` for at most WIKIMEDIA_BATCH files, keyed by normalised file name. Missing files are absent. */
  abstract getImages(
    files: readonly string[],
  ): Promise<Map<string, CommonsImage>>;
}
