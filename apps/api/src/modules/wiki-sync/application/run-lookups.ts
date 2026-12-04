// Per-run, memoised, batched Wikimedia lookups. A failed batch becomes one warning and its items are
// simply unknown for the rest of the run; nothing else fails.
import { type RunStatsRecorder, safeRunError } from '../domain/sync-run.js';
import type { ResolvedPage, WikidataFacts } from '../domain/wiki-page.js';
import { normalizeFileName } from '../domain/media-rules.js';
import {
  type CommonsClient,
  type CommonsImage,
  WIKIMEDIA_BATCH,
  type WikidataClient,
  type WikipediaClient,
} from './ports/wikimedia.ports.js';

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

class BatchedMemo<V> {
  private readonly known = new Map<string, V>();
  private readonly attempted = new Set<string>();
  private batches = 0;

  constructor(
    private readonly label: string,
    private readonly fetchBatch: (
      keys: readonly string[],
    ) => Promise<Map<string, V>>,
    private readonly recorder: RunStatsRecorder,
  ) {}

  async get(keys: Iterable<string>): Promise<Map<string, V>> {
    const wanted = [...new Set(keys)];
    const missing = wanted.filter((key) => !this.attempted.has(key));
    for (const batch of chunk(missing, WIKIMEDIA_BATCH)) {
      batch.forEach((key) => this.attempted.add(key));
      this.batches += 1;
      try {
        for (const [key, value] of await this.fetchBatch(batch)) {
          this.known.set(key, value);
        }
      } catch (error) {
        this.recorder.warn(
          `${this.label} batch ${this.batches} failed: ${safeRunError(error)}`,
        );
      }
    }
    return new Map(
      wanted.flatMap((key) =>
        this.known.has(key) ? [[key, this.known.get(key) as V]] : [],
      ),
    );
  }
}

export class RunLookups {
  private readonly pages: BatchedMemo<ResolvedPage>;
  private readonly facts: BatchedMemo<WikidataFacts>;
  private readonly images: BatchedMemo<CommonsImage>;

  constructor(
    wikipedia: WikipediaClient,
    wikidata: WikidataClient,
    commons: CommonsClient,
    recorder: RunStatsRecorder,
  ) {
    this.pages = new BatchedMemo(
      'Wikipedia title',
      (titles) => wikipedia.resolveTitles(titles),
      recorder,
    );
    this.facts = new BatchedMemo(
      'Wikidata',
      (ids) => wikidata.getFacts(ids),
      recorder,
    );
    this.images = new BatchedMemo(
      'Commons imageinfo',
      (files) => commons.getImages(files),
      recorder,
    );
  }

  /** Keyed by the requested title. */
  resolve(titles: Iterable<string>): Promise<Map<string, ResolvedPage>> {
    return this.pages.get(titles);
  }

  wikidata(ids: Iterable<string | null>): Promise<Map<string, WikidataFacts>> {
    return this.facts.get([...ids].filter((id): id is string => id !== null));
  }

  /** Keyed by normalised file name. */
  commons(files: Iterable<string>): Promise<Map<string, CommonsImage>> {
    return this.images.get([...files].map(normalizeFileName));
  }
}
