import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type Extraction,
  restrictTitlesToLinks,
} from '../../domain/extraction.js';
import { type RunStatsRecorder, safeRunError } from '../../domain/sync-run.js';
import {
  ArticleExtractor,
  ExtractionCache,
} from '../ports/article-extractor.port.js';
import { SyncLog } from '../ports/repositories.port.js';
import { WikipediaClient } from '../ports/wikimedia.ports.js';
import type { ReadArticle, ReadSection } from './article-reader.service.js';

export type SectionExtraction = {
  readonly section: ReadSection;
  readonly extraction: Extraction;
};

/** sha256(section text + prompt version + model): an unchanged article costs nothing on the next run. */
export function extractionCacheKey(
  text: string,
  promptVersion: string,
  model: string,
): string {
  return createHash('sha256')
    .update(`${text}\u0000${promptVersion}\u0000${model}`, 'utf8')
    .digest('hex');
}

/**
 * Pipeline step 5a: each section through Claude, one at a time, behind the extraction cache.
 * A section that fails, is refused or stays invalid is skipped with a warning.
 */
@Injectable()
export class SectionExtractor {
  constructor(
    private readonly extractor: ArticleExtractor,
    private readonly cache: ExtractionCache,
    private readonly wikipedia: WikipediaClient,
    private readonly log: SyncLog,
  ) {}

  async extractAll(
    article: ReadArticle,
    recorder: RunStatsRecorder,
  ): Promise<SectionExtraction[]> {
    const results: SectionExtraction[] = [];
    for (const section of article.sections) {
      try {
        const extraction = await this.extractOne(article, section, recorder);
        if (extraction) {
          results.push({ section, extraction });
        }
      } catch (error) {
        recorder.warn(
          `Section "${section.heading}" failed: ${safeRunError(error)}`,
        );
      }
    }
    return results;
  }

  private async extractOne(
    article: ReadArticle,
    section: ReadSection,
    recorder: RunStatsRecorder,
  ): Promise<Extraction | null> {
    const key = extractionCacheKey(
      section.text,
      this.extractor.promptVersion,
      this.extractor.model,
    );
    const cached = await this.cache.get(key);
    if (cached) {
      recorder.add('llmCacheHits');
      return cached.extraction;
    }

    const links =
      section.index === null
        ? article.links
        : await this.wikipedia.getSectionLinks(article.title, section.index);
    const outcome = await this.extractor.extract({
      heading: section.heading,
      text: section.text,
      links,
    });
    recorder.addLlmCall(outcome.usage);

    if (outcome.kind === 'refused') {
      recorder.warn(`Section "${section.heading}" skipped: the model refused`);
      return null;
    }
    if (outcome.kind === 'invalid') {
      this.log.warn(
        `extract-section invalid after repair for "${section.heading}": ${outcome.issues}`,
      );
      recorder.warn(
        `Section "${section.heading}" skipped: invalid model output after one repair attempt`,
      );
      return null;
    }

    const extraction = restrictTitlesToLinks(outcome.extraction, links);
    await this.cache.put(key, {
      extraction,
      usage: outcome.usage,
      promptVersion: this.extractor.promptVersion,
      model: this.extractor.model,
    });
    return extraction;
  }
}
