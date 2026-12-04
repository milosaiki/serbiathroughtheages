// What Claude extracts from one article section, and the deterministic checks applied to it.
import {
  type SyncEntityType,
  TEXT_ITEM_FIELDS,
  TEXT_SUGGESTABLE_FIELDS,
} from '@srb/contracts';
import { normalizeTitle } from './title-normalization.js';

export const EXTRACTED_ENTITY_KINDS = ['battle', 'person', 'place'] as const;
export type ExtractedEntityKind = (typeof EXTRACTED_ENTITY_KINDS)[number];

export type ExtractedEvent = {
  readonly year: string;
  readonly text: string;
  readonly quote: string;
};

export type ExtractedEntity = {
  readonly kind: ExtractedEntityKind;
  readonly name: string;
  /** Only ever a title from the section's own link list (enforced by `restrictTitlesToLinks`). */
  readonly wikipediaTitle: string | null;
};

export type Extraction = {
  readonly events: readonly ExtractedEvent[];
  readonly entities: readonly ExtractedEntity[];
};

export const EMPTY_EXTRACTION: Extraction = { events: [], entities: [] };

export const MAX_QUOTE_WORDS = 25;
export const MAX_EVIDENCE_CHARS = 300;

export function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

/** Whitespace-, quote- and dash-insensitive form used for verbatim checks. */
function looseText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’`]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function containsVerbatim(haystack: string, needle: string): boolean {
  const n = looseText(needle);
  return n.length > 0 && looseText(haystack).includes(n);
}

/** The year as digits somewhere in the text (not part of a longer number). */
export function yearAppearsIn(text: string, year: number): boolean {
  return new RegExp(`(?<!\\d)${year}(?!\\d)`).test(text);
}

export type EventCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'no-year'
        | 'year-not-in-text'
        | 'quote-not-verbatim'
        | 'quote-too-long';
    };

/** Spec rules: events need a year present in the text and a verbatim quote of at most 25 words. */
export function checkEvent(
  event: ExtractedEvent,
  year: number | null,
  sectionText: string,
): EventCheck {
  if (year === null) {
    return { ok: false, reason: 'no-year' };
  }
  if (!yearAppearsIn(sectionText, year)) {
    return { ok: false, reason: 'year-not-in-text' };
  }
  if (wordCount(event.quote) > MAX_QUOTE_WORDS) {
    return { ok: false, reason: 'quote-too-long' };
  }
  if (!containsVerbatim(sectionText, event.quote)) {
    return { ok: false, reason: 'quote-not-verbatim' };
  }
  return { ok: true };
}

/**
 * Model output never names a page by itself: a proposed title survives only if it is one of the
 * section's links (compared after normalisation), and is replaced by that link's exact title.
 */
export function restrictTitlesToLinks(
  extraction: Extraction,
  links: readonly string[],
): Extraction {
  const byKey = new Map(links.map((link) => [normalizeTitle(link), link]));
  return {
    events: extraction.events,
    entities: extraction.entities.map((entity) => ({
      ...entity,
      wikipediaTitle:
        entity.wikipediaTitle === null
          ? null
          : (byKey.get(normalizeTitle(entity.wikipediaTitle)) ?? null),
    })),
  };
}

// ---- per-record profile (extract-profile prompt) ----------------------------------------------

/** Every proposal cites the source it came from and a verbatim excerpt of it. */
export type ProfileEvidence = {
  /** Exactly one of the input source URLs (enforced by the strict schema). */
  readonly sourceUrl: string;
  /** Verbatim excerpt of that source, at most MAX_QUOTE_WORDS words. */
  readonly quote: string;
};

export type YearRange = readonly [from: number, to: number];

/** A replacement for one of `TEXT_SUGGESTABLE_FIELDS[type]` ("field" suggestion, origin "llm"). */
export type ProfileFieldProposal = ProfileEvidence &
  (
    | { readonly field: 'reignRanges'; readonly value: readonly YearRange[] }
    | { readonly field: ProfileTextField; readonly value: string }
  );

/** Every field Claude may replace from text, across the types. */
export type TextSuggestableField =
  (typeof TEXT_SUGGESTABLE_FIELDS)[SyncEntityType][number];

/** The text-valued ones (reignRanges is the one non-text field). */
export type ProfileTextField = Exclude<TextSuggestableField, 'reignRanges'>;

const PROFILE_TEXT_FIELDS: ReadonlySet<string> = new Set(
  Object.values(TEXT_SUGGESTABLE_FIELDS)
    .flat()
    .filter((f) => f !== 'reignRanges'),
);

export function isProfileTextField(field: string): field is ProfileTextField {
  return PROFILE_TEXT_FIELDS.has(field);
}

export type ProfileTargets = {
  readonly fields: readonly TextSuggestableField[];
  /** facts + relations ("item" suggestions): people only. */
  readonly items: boolean;
  /** dated events ("event" suggestions): eras only. */
  readonly events: boolean;
};

/** What a record of this type can receive from its sources (spec §3 table). */
export function profileTargets(entityType: SyncEntityType): ProfileTargets {
  return {
    fields: TEXT_SUGGESTABLE_FIELDS[entityType],
    items: entityType in TEXT_ITEM_FIELDS,
    events: entityType === 'eras',
  };
}

/** False for types with nothing to propose (cities): the call is skipped. */
export function hasProfileTargets(entityType: SyncEntityType): boolean {
  const targets = profileTargets(entityType);
  return targets.fields.length > 0 || targets.items || targets.events;
}

/** One item to append to a person's list field ("item" suggestion). */
export type ProfileItemProposal = ProfileEvidence &
  (
    | { readonly field: 'facts'; readonly fact: string }
    | {
        readonly field: 'relations';
        readonly relation: {
          readonly label: string;
          readonly values: readonly string[];
        };
      }
  );

/** A dated event to append to an era ("event" suggestion). */
export type ProfileEvent = ProfileEvidence & {
  readonly year: string;
  readonly text: string;
};

/** What Claude proposes for one record from its sources. Items are people-only, events eras-only. */
export type ProfileExtraction = {
  readonly fields: readonly ProfileFieldProposal[];
  readonly items: readonly ProfileItemProposal[];
  readonly events: readonly ProfileEvent[];
};

export const EMPTY_PROFILE: ProfileExtraction = {
  fields: [],
  items: [],
  events: [],
};

export type ProfileSourceText = { readonly url: string; readonly text: string };

export type ProfileDrop = {
  readonly what: string;
  readonly reason: 'quote-not-verbatim' | 'unchanged' | 'already-present';
};

function normalizedText(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function sameValue(
  current: unknown,
  proposed: string | readonly YearRange[],
): boolean {
  if (typeof proposed === 'string') {
    return (
      typeof current === 'string' &&
      normalizedText(current) === normalizedText(proposed)
    );
  }
  return JSON.stringify(current ?? null) === JSON.stringify(proposed);
}

function currentFacts(current: Readonly<Record<string, unknown>>): Set<string> {
  const facts = Array.isArray(current.facts) ? current.facts : [];
  return new Set(
    facts.filter((f): f is string => typeof f === 'string').map(normalizedText),
  );
}

/**
 * Deterministic checks the prompt asks for but the schema cannot enforce: the quote must be
 * verbatim in the source it cites, a replacement must differ from the current value, and a fact
 * must not already be in the record. Failing proposals are dropped (and reported) rather than
 * failing the whole extraction.
 */
export function checkProfile(
  profile: ProfileExtraction,
  current: Readonly<Record<string, unknown>>,
  sources: readonly ProfileSourceText[],
): {
  readonly profile: ProfileExtraction;
  readonly dropped: readonly ProfileDrop[];
} {
  const textOf = new Map(sources.map((s) => [s.url, s.text]));
  const dropped: ProfileDrop[] = [];
  const verbatim = (what: string, evidence: ProfileEvidence): boolean => {
    if (
      containsVerbatim(textOf.get(evidence.sourceUrl) ?? '', evidence.quote)
    ) {
      return true;
    }
    dropped.push({ what, reason: 'quote-not-verbatim' });
    return false;
  };

  const fields = profile.fields.filter((p) => {
    if (sameValue(current[p.field], p.value)) {
      dropped.push({ what: `field ${p.field}`, reason: 'unchanged' });
      return false;
    }
    return verbatim(`field ${p.field}`, p);
  });

  const known = currentFacts(current);
  const items = profile.items.filter((item) => {
    if (item.field === 'facts' && known.has(normalizedText(item.fact))) {
      dropped.push({ what: 'fact', reason: 'already-present' });
      return false;
    }
    return verbatim(
      item.field === 'facts' ? 'fact' : `relation ${item.relation.label}`,
      item,
    );
  });

  const events = profile.events.filter((e) => verbatim(`event ${e.year}`, e));
  return { profile: { fields, items, events }, dropped };
}
