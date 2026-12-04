import { Injectable } from '@nestjs/common';
import {
  type DiffableEntity,
  diffAgainstWikidata,
} from '../../domain/field-diff.js';
import { fieldFingerprint } from '../../domain/fingerprint.js';
import type { NewSuggestion } from '../../domain/suggestion.js';
import { type EntityRef, wikidataUrl } from '../../domain/sync-entity.js';
import type { WikidataFacts } from '../../domain/wiki-page.js';

export type DiffTarget = {
  readonly ref: EntityRef;
  readonly entity: DiffableEntity;
  readonly wikidataId: string;
};

/** Pipeline step 3: Wikidata facts that differ from curated WIKIDATA_SUGGESTABLE_FIELDS become field suggestions. */
@Injectable()
export class WikidataDiffer {
  diff(
    targets: readonly DiffTarget[],
    facts: Map<string, WikidataFacts>,
  ): NewSuggestion[] {
    return targets.flatMap((target) => {
      const itemFacts = facts.get(target.wikidataId);
      if (!itemFacts) {
        return [];
      }
      return diffAgainstWikidata(target.entity, itemFacts).map(
        (change): NewSuggestion => ({
          kind: 'field',
          origin: 'wikidata',
          entityType: target.ref.entityType,
          entityId: target.ref.entityId,
          proposal: change,
          sourceUrl: wikidataUrl(target.wikidataId),
          evidence: null,
          fingerprint: fieldFingerprint(
            target.ref.entityType,
            target.ref.entityId,
            change.field,
            change.current,
            change.proposed,
          ),
        }),
      );
    });
  }
}
