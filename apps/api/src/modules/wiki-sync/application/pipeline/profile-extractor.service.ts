import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  checkProfile,
  EMPTY_PROFILE,
  hasProfileTargets,
  type ProfileExtraction,
} from '../../domain/extraction.js';
import { canonicalJson } from '../../domain/fingerprint.js';
import { type RunStatsRecorder, safeRunError } from '../../domain/sync-run.js';
import {
  ArticleExtractor,
  ExtractionCache,
  type ProfileInput,
} from '../ports/article-extractor.port.js';
import { SyncLog } from '../ports/repositories.port.js';

/**
 * sha256(canonical {entityType, name, current, sources} + prompt version + model). Object keys are
 * sorted, so the same values in another key order hit the same entry; source order is kept (it is
 * the prompt order). `name` is included because it is part of the prompt.
 */
export function profileCacheKey(
  input: ProfileInput,
  promptVersion: string,
  model: string,
): string {
  const content = canonicalJson({
    entityType: input.entityType,
    name: input.name,
    current: input.current,
    sources: input.sources.map((s) => ({ url: s.url, text: s.text })),
  });
  return createHash('sha256')
    .update(`${content}\u0000${promptVersion}\u0000${model}`, 'utf8')
    .digest('hex');
}

/**
 * Per-record sync step 4: one record's sources through Claude (extract-profile), behind the
 * extraction cache. Null when the record was skipped (the model failed, refused, or stayed invalid),
 * with a run warning; an empty profile when there is nothing to ask (no text, or a type with no
 * text fields). Proposals whose quote isn't verbatim in the cited source, or that repeat the current
 * value, are dropped before caching.
 */
@Injectable()
export class ProfileExtractor {
  constructor(
    private readonly extractor: ArticleExtractor,
    private readonly cache: ExtractionCache,
    private readonly log: SyncLog,
  ) {}

  async extract(
    input: ProfileInput,
    recorder: RunStatsRecorder,
  ): Promise<ProfileExtraction | null> {
    const sources = input.sources.filter((s) => s.text.trim().length > 0);
    if (!hasProfileTargets(input.entityType) || sources.length === 0) {
      return EMPTY_PROFILE;
    }
    const call: ProfileInput = { ...input, sources };
    const label = `${input.entityType} "${input.name}"`;
    try {
      return await this.extractCached(call, label, recorder);
    } catch (error) {
      recorder.warn(`Text sync for ${label} failed: ${safeRunError(error)}`);
      return null;
    }
  }

  private async extractCached(
    input: ProfileInput,
    label: string,
    recorder: RunStatsRecorder,
  ): Promise<ProfileExtraction | null> {
    const key = profileCacheKey(
      input,
      this.extractor.profilePromptVersion,
      this.extractor.model,
    );
    const cached = await this.cache.getProfile(key);
    if (cached) {
      recorder.add('llmCacheHits');
      return cached.profile;
    }

    const outcome = await this.extractor.extractProfile(input);
    recorder.addLlmCall(outcome.usage);

    if (outcome.kind === 'refused') {
      recorder.warn(`Text sync for ${label} skipped: the model refused`);
      return null;
    }
    if (outcome.kind === 'invalid') {
      this.log.warn(
        `extract-profile invalid after repair for ${label}: ${outcome.issues}`,
      );
      recorder.warn(
        `Text sync for ${label} skipped: invalid model output after one repair attempt`,
      );
      return null;
    }

    const { profile, dropped } = checkProfile(
      outcome.profile,
      input.current,
      input.sources,
    );
    for (const drop of dropped) {
      this.log.info(
        `extract-profile dropped ${drop.what} for ${label}: ${drop.reason}`,
      );
    }
    await this.cache.putProfile(key, {
      profile,
      usage: outcome.usage,
      promptVersion: this.extractor.profilePromptVersion,
      model: this.extractor.model,
    });
    return profile;
  }
}
