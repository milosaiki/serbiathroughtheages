// The six linkable resources and the entity kind each holds. Pure, framework-free.
import type { SyncEntityType } from '@srb/contracts';

export type EntityKind = 'era' | 'person' | 'battle' | 'dynasty' | 'city' | 'place';

export const KIND_OF: Readonly<Record<SyncEntityType, EntityKind>> = {
  eras: 'era',
  people: 'person',
  battles: 'battle',
  dynasties: 'dynasty',
  cities: 'city',
  places: 'place',
};

export type EntityRef = { readonly entityType: SyncEntityType; readonly entityId: string };

export function refKey(ref: EntityRef): string {
  return `${ref.entityType}:${ref.entityId}`;
}

/** Display/attribution URL. The title is percent-encoded; it is never used to build a request URL. */
export function wikipediaUrl(title: string, fragment?: string): string {
  const path = encodeURIComponent(title.replace(/ /g, '_'));
  const hash = fragment ? `#${encodeURIComponent(fragment.replace(/ /g, '_'))}` : '';
  return `https://en.wikipedia.org/wiki/${path}${hash}`;
}

export function wikidataUrl(qid: string): string {
  return `https://www.wikidata.org/wiki/${encodeURIComponent(qid)}`;
}

export function isWikidataId(value: string): boolean {
  return /^Q[1-9][0-9]*$/.test(value);
}
