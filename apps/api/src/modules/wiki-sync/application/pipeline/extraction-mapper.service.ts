import { Injectable } from '@nestjs/common';
import {
  battleCreateSchema,
  type CreateProposal,
  personCreateSchema,
  placeCreateSchema,
} from '@srb/contracts';
import { eraForYear, parseEventYear } from '../../domain/era-assignment.js';
import {
  checkEvent,
  type ExtractedEntity,
  type ExtractedEntityKind,
  type ExtractedEvent,
} from '../../domain/extraction.js';
import { roundCoordinates } from '../../domain/field-diff.js';
import { createFingerprint } from '../../domain/fingerprint.js';
import { isLinkablePage } from '../../domain/matching.js';
import { slugify } from '../../domain/slug.js';
import type { NewSuggestion } from '../../domain/suggestion.js';
import { wikipediaUrl } from '../../domain/sync-entity.js';
import { matchKey, normalizeTitle } from '../../domain/title-normalization.js';
import type { WikidataFacts } from '../../domain/wiki-page.js';
import type { ContentSnapshot } from '../content-snapshot.js';
import { SyncLog, type WikiLinkRecord } from '../ports/repositories.port.js';
import { WikipediaClient } from '../ports/wikimedia.ports.js';
import type { RunLookups } from '../run-lookups.js';
import { eraEventSuggestion } from './era-event-suggestion.js';
import type { SectionExtraction } from './section-extractor.service.js';

type Resource = CreateProposal['resource'];

const RESOURCE_OF: Readonly<Record<ExtractedEntityKind, Resource>> = {
  battle: 'battles',
  person: 'people',
  place: 'places',
};

/** Draft text taken from the Wikipedia summary is a starting point only; the admin rewrites it. */
const MAX_DRAFT_TEXT = 600;

type Missing = {
  entity: ExtractedEntity;
  resource: Resource;
  sourceUrl: string;
};

/** Names and link titles already in the DB, per create resource (places also check cities). */
function knownKeys(
  snapshot: ContentSnapshot,
  links: readonly WikiLinkRecord[],
): Record<Resource, Set<string>> {
  const titles = (types: readonly string[]): string[] =>
    links
      .filter((l) => types.includes(l.entityType))
      .flatMap((l) => [
        normalizeTitle(l.wikipediaTitle),
        matchKey(l.wikipediaTitle),
      ]);
  return {
    people: new Set([
      ...snapshot.people.map((p) => matchKey(p.name)),
      ...titles(['people']),
    ]),
    battles: new Set([
      ...snapshot.battles.map((b) => matchKey(b.name)),
      ...titles(['battles']),
    ]),
    places: new Set([
      ...snapshot.places.map((p) => matchKey(p.name)),
      ...snapshot.cities.map((c) => matchKey(c.name)),
      ...titles(['places', 'cities']),
    ]),
  };
}

function isKnown(
  known: Set<string>,
  entity: ExtractedEntity,
  resolvedTitle: string | null,
): boolean {
  const keys = [matchKey(entity.name), entity.wikipediaTitle, resolvedTitle]
    .filter((k): k is string => k !== null)
    .flatMap((k) => [normalizeTitle(k), matchKey(k)]);
  return keys.some((k) => known.has(k));
}

function trimSentence(text: string): string {
  if (text.length <= MAX_DRAFT_TEXT) {
    return text;
  }
  const cut = text.slice(0, MAX_DRAFT_TEXT);
  const end = cut.lastIndexOf('. ');
  return end > 200 ? cut.slice(0, end + 1) : cut;
}

function lifeLabel(facts: WikidataFacts): string | undefined {
  if (facts.birthYear !== null && facts.deathYear !== null) {
    return `${facts.birthYear}–${facts.deathYear}`;
  }
  if (facts.deathYear !== null) {
    return `d. ${facts.deathYear}`;
  }
  return facts.birthYear !== null ? `b. ${facts.birthYear}` : undefined;
}

const CREATE_SHAPES = {
  people: personCreateSchema.shape,
  battles: battleCreateSchema.shape,
  places: placeCreateSchema.shape,
} as const;

/**
 * Contract for `proposal.draft`: only the resource's *CreateSchema keys, each value valid for its
 * field (so the admin form can prefill it). Unknown keys, empty values and invalid values are dropped.
 */
export function conformDraft(
  resource: Resource,
  draft: Record<string, unknown>,
): Record<string, unknown> {
  const shape: Record<string, { safeParse(value: unknown): { success: boolean } }> =
    CREATE_SHAPES[resource];
  return Object.fromEntries(
    Object.entries(draft).filter(
      ([key, value]) =>
        value !== undefined &&
        value !== null &&
        key in shape &&
        shape[key].safeParse(value).success,
    ),
  );
}

/**
 * Pipeline step 5b: Claude's output becomes `event` suggestions (era by year) and `create` drafts for
 * battles, people and places missing from the DB, enriched with Wikidata facts when they have a title.
 */
@Injectable()
export class ExtractionMapper {
  constructor(
    private readonly wikipedia: WikipediaClient,
    private readonly log: SyncLog,
  ) {}

  async map(
    items: readonly SectionExtraction[],
    snapshot: ContentSnapshot,
    links: readonly WikiLinkRecord[],
    lookups: RunLookups,
  ): Promise<NewSuggestion[]> {
    const events = items.flatMap(({ section, extraction }) =>
      extraction.events.flatMap((event) =>
        this.eventSuggestion(event, section.text, section.url, snapshot),
      ),
    );
    const missing = items.flatMap(({ section, extraction }) =>
      extraction.entities.map((entity) => ({
        entity,
        resource: RESOURCE_OF[entity.kind],
        sourceUrl: section.url,
      })),
    );
    return [
      ...events,
      ...(await this.createSuggestions(missing, snapshot, links, lookups)),
    ];
  }

  private eventSuggestion(
    event: ExtractedEvent,
    text: string,
    sourceUrl: string,
    snapshot: ContentSnapshot,
  ): NewSuggestion[] {
    const year = parseEventYear(event.year);
    const check = checkEvent(event, year, text);
    if (!check.ok || year === null) {
      this.log.info(
        `event dropped (${check.ok ? 'no-year' : check.reason}): ${event.year} ${event.text.slice(0, 80)}`,
      );
      return [];
    }
    const eraId = eraForYear(snapshot.eras, year);
    const era = snapshot.eras.find((e) => e.id === eraId);
    const suggestion = era ? eraEventSuggestion(era, event, sourceUrl) : null;
    return suggestion ? [suggestion] : [];
  }

  private async createSuggestions(
    candidates: readonly Missing[],
    snapshot: ContentSnapshot,
    links: readonly WikiLinkRecord[],
    lookups: RunLookups,
  ): Promise<NewSuggestion[]> {
    const titles = candidates.flatMap((c) =>
      c.entity.wikipediaTitle === null ? [] : [c.entity.wikipediaTitle],
    );
    const pages = await lookups.resolve(titles);
    const facts = await lookups.wikidata(
      [...pages.values()].map((p) => p.wikidataId),
    );
    const known = knownKeys(snapshot, links);
    const seen = new Set<string>();

    const suggestions: NewSuggestion[] = [];
    for (const candidate of candidates) {
      const page =
        candidate.entity.wikipediaTitle === null
          ? undefined
          : pages.get(candidate.entity.wikipediaTitle);
      const title = page && isLinkablePage(page) ? page.title : null;
      const fingerprint = createFingerprint(
        candidate.resource,
        title ?? candidate.entity.name,
      );
      if (
        seen.has(fingerprint) ||
        isKnown(known[candidate.resource], candidate.entity, title)
      ) {
        continue;
      }
      seen.add(fingerprint);
      const pageFacts = page?.wikidataId
        ? (facts.get(page.wikidataId) ?? null)
        : null;
      const draft = await this.draft(candidate, title, pageFacts, snapshot);
      suggestions.push({
        kind: 'create',
        origin: 'llm',
        entityType: candidate.resource,
        entityId: null,
        proposal: {
          resource: candidate.resource,
          draft,
          wikipediaTitle: title,
        },
        sourceUrl: title ? wikipediaUrl(title) : candidate.sourceUrl,
        evidence: null,
        fingerprint,
      });
    }
    return suggestions;
  }

  private async draft(
    candidate: Missing,
    title: string | null,
    facts: WikidataFacts | null,
    snapshot: ContentSnapshot,
  ): Promise<Record<string, unknown>> {
    const name = candidate.entity.name.trim();
    const summary = title ? await this.summaryText(title) : undefined;
    const coordinates = facts?.coordinates
      ? roundCoordinates(facts.coordinates)
      : null;
    switch (candidate.resource) {
      case 'people':
        return conformDraft('people', {
          id: slugify(name),
          name,
          nameCyr: facts?.cyrillicNames[0],
          life: facts ? lifeLabel(facts) : undefined,
          bio: summary,
        });
      case 'battles': {
        const year = facts?.pointInTime ?? facts?.startYear ?? null;
        return conformDraft('battles', {
          id: slugify(year === null ? name : `${name} ${year}`),
          name,
          year,
          dateLabel: year === null ? undefined : String(year),
          eraId: year === null ? undefined : eraForYear(snapshot.eras, year),
          lon: coordinates?.lon,
          lat: coordinates?.lat,
          summary,
        });
      }
      case 'places':
        return conformDraft('places', {
          id: slugify(name),
          name,
          lon: coordinates?.lon,
          lat: coordinates?.lat,
          description: summary,
        });
    }
  }

  /** The REST summary's lead text, as a draft starting point. Failures just leave it out. */
  private async summaryText(title: string): Promise<string | undefined> {
    try {
      const summary = await this.wikipedia.getSummary(title);
      return summary?.extract ? trimSentence(summary.extract) : undefined;
    } catch {
      return undefined;
    }
  }
}
