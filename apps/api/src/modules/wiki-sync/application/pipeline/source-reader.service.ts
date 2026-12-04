import { Injectable } from '@nestjs/common';
import {
  sourceKindOf,
  wikipediaTitleFromInput,
  wikipediaTitleSchema,
} from '@srb/contracts';
import { ArticleReader, type ReadArticle } from './article-reader.service.js';
import { WebPageReader } from './web-page-reader.service.js';

/** A Wikipedia source URL whose title is not one MediaWiki could have (empty, too long, `#<>[]{}|`). */
export class InvalidWikipediaTitleError extends Error {
  constructor() {
    super('the Wikipedia URL does not name a valid article title');
    this.name = 'InvalidWikipediaTitleError';
  }
}

/**
 * Pipeline step 1 for any source URL (docs/wiki-sync.md, "Sources"): an en.wikipedia.org article goes
 * through MediaWiki (sections and links), any other page through the guarded web reader (text only,
 * `links: []`, so it never auto-links or attaches images).
 */
@Injectable()
export class SourceReader {
  constructor(
    private readonly articles: ArticleReader,
    private readonly webPages: WebPageReader,
  ) {}

  async read(url: string): Promise<ReadArticle> {
    if (sourceKindOf(url) === 'wikipedia') {
      // The title comes from an admin-supplied URL (percent-decoded), so it gets the same title
      // rules as a manual wiki link before it is sent to MediaWiki.
      const title = wikipediaTitleSchema.safeParse(
        wikipediaTitleFromInput(url),
      );
      if (!title.success) {
        throw new InvalidWikipediaTitleError();
      }
      return this.articles.read(title.data);
    }
    return this.webPages.read(url);
  }
}
