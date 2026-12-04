import { Injectable } from '@nestjs/common';
import {
  capSectionText,
  headingKey,
  isSkippedHeading,
  LEAD_HEADING,
  splitExtract,
} from '../../domain/article.js';
import { wikipediaUrl } from '../../domain/sync-entity.js';
import {
  type ArticleSource,
  WikipediaClient,
} from '../ports/wikimedia.ports.js';

export type ReadSection = {
  /** Parse-API section index (0 = lead); null when the heading could not be mapped. */
  readonly index: number | null;
  readonly heading: string;
  /** Capped at MAX_SECTION_CHARS. */
  readonly text: string;
  readonly url: string;
};

export type ReadArticle = {
  readonly title: string;
  readonly url: string;
  readonly links: readonly string[];
  readonly sections: readonly ReadSection[];
};

/** Maps each level-2 heading to its parse-API index, in order (repeated headings map one by one). */
function sectionIndexer(
  source: ArticleSource,
): (heading: string) => number | null {
  const queues = new Map<string, number[]>();
  for (const section of source.sections.filter((s) => s.level === 2)) {
    const key = headingKey(section.heading);
    queues.set(key, [...(queues.get(key) ?? []), section.index]);
  }
  return (heading) => {
    if (heading === LEAD_HEADING) {
      return 0;
    }
    return queues.get(headingKey(heading))?.shift() ?? null;
  };
}

/** Pipeline step 1: the source article as plain-text sections, minus the non-history ones. */
@Injectable()
export class ArticleReader {
  constructor(private readonly wikipedia: WikipediaClient) {}

  async read(title: string): Promise<ReadArticle> {
    const source = await this.wikipedia.getArticle(title);
    const indexOf = sectionIndexer(source);
    const sections = splitExtract(source.extract)
      .map((section) => ({ ...section, index: indexOf(section.heading) }))
      .filter(
        (section) =>
          !isSkippedHeading(section.heading) && section.text.length > 0,
      )
      .map((section) => ({
        index: section.index,
        heading: section.heading,
        text: capSectionText(section.text),
        url:
          section.heading === LEAD_HEADING
            ? wikipediaUrl(source.title)
            : wikipediaUrl(source.title, section.heading),
      }));
    return {
      title: source.title,
      url: wikipediaUrl(source.title),
      links: source.links,
      sections,
    };
  }
}
