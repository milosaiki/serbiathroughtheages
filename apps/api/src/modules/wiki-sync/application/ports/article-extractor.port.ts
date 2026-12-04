// PORT: Claude (or any model) extracting from untrusted source text: events and entities from one
// article section (extract-section), or field/item/event proposals for one record (extract-profile).
import type { SyncEntityType } from '@srb/contracts';
import type {
  Extraction,
  ProfileExtraction,
  ProfileSourceText,
} from '../../domain/extraction.js';
import type { LlmUsage } from '../../domain/sync-run.js';

export type SectionInput = {
  readonly heading: string;
  /** Already capped (domain MAX_SECTION_CHARS). */
  readonly text: string;
  readonly links: readonly string[];
};

/** The ways a call can end; `T` is the validated payload of the ok case. */
type Outcome<K extends string, T> =
  | ({ readonly kind: 'ok'; readonly usage: LlmUsage } & Readonly<Record<K, T>>)
  /** The whole fallback chain refused: the input is skipped with a warning. */
  | { readonly kind: 'refused'; readonly usage: LlmUsage }
  /** Still invalid after the one repair attempt. */
  | {
      readonly kind: 'invalid';
      readonly usage: LlmUsage;
      readonly issues: string;
    };

export type ExtractionOutcome = Outcome<'extraction', Extraction>;

/** One record's per-record sync input (docs/superpowers/specs/2026-11-15-sources-and-entity-sync-design.md §3). */
export type ProfileInput = {
  readonly entityType: SyncEntityType;
  readonly name: string;
  /** The record's current values for its text fields (TEXT_SUGGESTABLE_FIELDS + item/event lists). */
  readonly current: Readonly<Record<string, unknown>>;
  /** Plain text per source, in order, already capped (40 000 characters in total). */
  readonly sources: readonly ProfileSourceText[];
};

export type ProfileOutcome = Outcome<'profile', ProfileExtraction>;

export abstract class ArticleExtractor {
  /** False when no API key is configured: the run skips the step and reports llmEnabled: false. */
  abstract readonly enabled: boolean;
  abstract readonly promptVersion: string;
  abstract readonly profilePromptVersion: string;
  abstract readonly model: string;
  abstract extract(section: SectionInput): Promise<ExtractionOutcome>;
  abstract extractProfile(input: ProfileInput): Promise<ProfileOutcome>;
}

export type CachedExtraction = {
  readonly extraction: Extraction;
  readonly usage: LlmUsage;
};

export type CachedProfile = {
  readonly profile: ProfileExtraction;
  readonly usage: LlmUsage;
};

type CacheMeta = { readonly promptVersion: string; readonly model: string };

/**
 * PORT: validated model output, keyed by content hash + prompt version + model. One table holds
 * both kinds; each getter returns null for an entry of the other kind.
 * - sections: sha256(section text + prompt version + model)
 * - profiles: sha256(canonical {entityType, current, sources} + prompt version + model)
 */
export abstract class ExtractionCache {
  abstract get(key: string): Promise<CachedExtraction | null>;
  abstract put(key: string, entry: CachedExtraction & CacheMeta): Promise<void>;
  abstract getProfile(key: string): Promise<CachedProfile | null>;
  abstract putProfile(
    key: string,
    entry: CachedProfile & CacheMeta,
  ): Promise<void>;
}
