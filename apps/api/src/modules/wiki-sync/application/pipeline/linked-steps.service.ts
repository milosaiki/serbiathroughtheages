import { Injectable } from '@nestjs/common';
import { chooseImage } from '../../domain/image-choice.js';
import type { YearSpan } from '../../domain/matching.js';
import type { NewSuggestion } from '../../domain/suggestion.js';
import { refKey } from '../../domain/sync-entity.js';
import type { ResolvedPage, WikidataFacts } from '../../domain/wiki-page.js';
import {
  type ContentSnapshot,
  indexByRef,
  snapshotEntities,
} from '../content-snapshot.js';
import {
  MediaRepository,
  type WikiLinkRecord,
  WikiLinkRepository,
} from '../ports/repositories.port.js';
import type { RunLookups } from '../run-lookups.js';
import { ImageCollector, type ImageTarget } from './image-collector.service.js';
import { type DiffTarget, WikidataDiffer } from './wikidata-differ.service.js';

/** A link whose record still exists, with its freshly resolved page. */
export type LinkedRecord = {
  readonly link: WikiLinkRecord;
  readonly page: ResolvedPage | undefined;
  readonly wikidataId: string | null;
  /** The record's years, to pick the coat of arms / flag of the right period. */
  readonly span: YearSpan | null;
};

/**
 * Pipeline steps 3 and 4 over any set of linked records: the full run passes every link, the
 * per-record run its one link. Suggestions are returned, not saved, so each run stores them through
 * saveSuggestions and counts them on its own recorder.
 */
@Injectable()
export class LinkedRecordSteps {
  constructor(
    private readonly differ: WikidataDiffer,
    private readonly images: ImageCollector,
    private readonly links: WikiLinkRepository,
    private readonly media: MediaRepository,
  ) {}

  /** Links whose record still exists, with the freshly resolved page (Wikidata id, page image). */
  async resolve(
    snapshot: ContentSnapshot,
    links: readonly WikiLinkRecord[],
    lookups: RunLookups,
  ): Promise<LinkedRecord[]> {
    const live = indexByRef(snapshotEntities(snapshot));
    const current = links.filter((link) => live.has(refKey(link)));
    const pages = await lookups.resolve(current.map((l) => l.wikipediaTitle));
    return current.map((link) => {
      const page = pages.get(link.wikipediaTitle);
      return {
        link,
        page,
        wikidataId: link.wikidataId ?? page?.wikidataId ?? null,
        span: live.get(refKey(link))?.span ?? null,
      };
    });
  }

  /** The Wikidata items of the linked records (memoised per run). */
  facts(
    linked: readonly LinkedRecord[],
    lookups: RunLookups,
  ): Promise<Map<string, WikidataFacts>> {
    return lookups.wikidata(linked.map((l) => l.wikidataId));
  }

  /** Step 3: Wikidata facts vs WIKIDATA_SUGGESTABLE_FIELDS, as field suggestions. */
  wikidataSuggestions(
    snapshot: ContentSnapshot,
    linked: readonly LinkedRecord[],
    facts: Map<string, WikidataFacts>,
  ): NewSuggestion[] {
    const live = indexByRef(snapshotEntities(snapshot));
    const targets: DiffTarget[] = linked.flatMap(({ link, wikidataId }) => {
      const entity = live.get(refKey(link));
      return entity && wikidataId
        ? [{ ref: entity.ref, entity: entity.diffable, wikidataId }]
        : [];
    });
    return this.differ.diff(targets, facts);
  }

  /** Records the sync (and the Wikidata id found) on every link whose item was read. */
  async markSynced(
    linked: readonly LinkedRecord[],
    facts: Map<string, WikidataFacts>,
  ): Promise<void> {
    const synced = linked.filter(
      (l) => l.wikidataId !== null && facts.has(l.wikidataId),
    );
    await this.links.markSynced(
      synced.map((l) => ({ ref: l.link, wikidataId: l.wikidataId })),
      new Date(),
    );
  }

  /**
   * Step 4, per role: image = P18, else the page image; coat-of-arms = one P94 value; flag = one P41
   * value (chooseImage: preferred rank, then the period overlapping the record's years most).
   * Hidden images are never re-attached (insertMissing keeps them). Returns how many were attached.
   */
  async attachImages(
    linked: readonly LinkedRecord[],
    facts: Map<string, WikidataFacts>,
    lookups: RunLookups,
  ): Promise<number> {
    const targets: ImageTarget[] = linked.flatMap(
      ({ link, page, wikidataId, span }) => {
        const item = wikidataId ? facts.get(wikidataId) : undefined;
        const ref = { entityType: link.entityType, entityId: link.entityId };
        const image = item?.image ?? page?.pageImage ?? null;
        const coatOfArms = chooseImage(item?.coatsOfArms ?? [], span);
        const flag = chooseImage(item?.flags ?? [], span);
        return [
          ...(image ? [{ ref, role: 'image' as const, file: image }] : []),
          ...(coatOfArms
            ? [{ ref, role: 'coat-of-arms' as const, file: coatOfArms.file }]
            : []),
          ...(flag ? [{ ref, role: 'flag' as const, file: flag.file }] : []),
        ];
      },
    );
    const media = await this.images.collect(targets, lookups);
    return this.media.insertMissing(media);
  }
}
