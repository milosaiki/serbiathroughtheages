import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { ResolvedPage } from '../../domain/wiki-page.js';
import {
  type ArticleSource,
  type PageSummary,
  WIKIMEDIA_BATCH,
  WikipediaClient,
} from '../../application/ports/wikimedia.ports.js';
import { normalizeFileName } from '../../domain/media-rules.js';
import {
  PoliteHttpClient,
  WikimediaRequestError,
} from '../http/polite-http.client.js';
import {
  followTitle,
  isSendableTitle,
  normalizedSchema,
  parseApiResponse,
  redirectsSchema,
} from './api-response.js';

const API = 'https://en.wikipedia.org/w/api.php';
const REST_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const MAX_LINK_PAGES = 20;

const extractSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        title: z.string(),
        missing: z.boolean().optional(),
        extract: z.string().optional(),
      }),
    ),
  }),
});

const linksSchema = z.object({
  continue: z.record(z.string(), z.string()).optional(),
  query: z.object({
    pages: z.array(
      z.object({
        links: z
          .array(z.object({ ns: z.number(), title: z.string() }))
          .optional(),
      }),
    ),
  }),
});

const sectionsSchema = z.object({
  parse: z.object({
    sections: z.array(
      z.object({
        level: z.coerce.number(),
        line: z.string(),
        index: z.string(),
      }),
    ),
  }),
});

const sectionLinksSchema = z.object({
  parse: z.object({
    links: z.array(z.object({ ns: z.number(), title: z.string() })),
  }),
});

const resolveSchema = z.object({
  query: z
    .object({
      normalized: normalizedSchema,
      redirects: redirectsSchema,
      pages: z
        .array(
          z.object({
            title: z.string(),
            missing: z.boolean().optional(),
            invalid: z.boolean().optional(),
            pageprops: z
              .object({
                wikibase_item: z.string().optional(),
                disambiguation: z.string().optional(),
              })
              .optional(),
            pageimage: z.string().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

const summarySchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  extract: z.string().optional(),
});

/** ADAPTER: English Wikipedia through the MediaWiki Action API (and the REST summary endpoint). */
@Injectable()
export class MediaWikiWikipediaClient extends WikipediaClient {
  constructor(private readonly http: PoliteHttpClient) {
    super();
  }

  async getArticle(title: string): Promise<ArticleSource> {
    const extractBody = await this.http.actionApi(API, {
      action: 'query',
      prop: 'extracts',
      explaintext: '1',
      exsectionformat: 'wiki',
      redirects: '1',
      titles: title,
    });
    const page = parseApiResponse(extractBody, extractSchema, 'article extract')
      .query.pages[0];
    if (!page || page.missing || page.extract === undefined) {
      throw new WikimediaRequestError(
        `Source article "${title}" not found`,
        404,
      );
    }
    const [links, sections] = await Promise.all([
      this.pageLinks(page.title),
      this.sections(page.title),
    ]);
    return { title: page.title, extract: page.extract, links, sections };
  }

  private async pageLinks(title: string): Promise<string[]> {
    const links: string[] = [];
    let cont: Record<string, string> = {};
    for (let page = 0; page < MAX_LINK_PAGES; page += 1) {
      const body = await this.http.actionApi(API, {
        action: 'query',
        prop: 'links',
        plnamespace: '0',
        pllimit: 'max',
        titles: title,
        ...cont,
      });
      const parsed = parseApiResponse(body, linksSchema, 'article links');
      links.push(
        ...parsed.query.pages
          .flatMap((p) => p.links ?? [])
          .filter((l) => l.ns === 0)
          .map((l) => l.title),
      );
      if (!parsed.continue) {
        break;
      }
      cont = parsed.continue;
    }
    return [...new Set(links)];
  }

  private async sections(title: string): Promise<ArticleSource['sections']> {
    const body = await this.http.actionApi(API, {
      action: 'parse',
      page: title,
      prop: 'sections',
      redirects: '1',
    });
    return parseApiResponse(body, sectionsSchema, 'article sections')
      .parse.sections.map((s) => ({
        index: Number(s.index),
        level: s.level,
        heading: s.line,
      }))
      .filter((s) => Number.isInteger(s.index));
  }

  async getSectionLinks(
    title: string,
    sectionIndex: number,
  ): Promise<string[]> {
    const body = await this.http.actionApi(API, {
      action: 'parse',
      page: title,
      prop: 'links',
      section: String(sectionIndex),
      redirects: '1',
    });
    const links = parseApiResponse(body, sectionLinksSchema, 'section links')
      .parse.links;
    return [...new Set(links.filter((l) => l.ns === 0).map((l) => l.title))];
  }

  async resolveTitles(
    titles: readonly string[],
  ): Promise<Map<string, ResolvedPage>> {
    const sendable = [...new Set(titles.filter(isSendableTitle))];
    if (sendable.length > WIKIMEDIA_BATCH) {
      throw new Error(`resolveTitles takes at most ${WIKIMEDIA_BATCH} titles`);
    }
    if (sendable.length === 0) {
      return new Map();
    }
    const body = await this.http.actionApi(API, {
      action: 'query',
      titles: sendable.join('|'),
      redirects: '1',
      prop: 'pageprops|pageimages',
      ppprop: 'wikibase_item|disambiguation',
      piprop: 'name',
      pilimit: String(WIKIMEDIA_BATCH),
    });
    const query = parseApiResponse(body, resolveSchema, 'title lookup').query;
    const pages = new Map((query?.pages ?? []).map((p) => [p.title, p]));
    const resolved = new Map<string, ResolvedPage>();
    for (const requested of sendable) {
      const target = followTitle(
        requested,
        query?.normalized,
        query?.redirects,
      );
      const page = pages.get(target.title);
      const exists = page !== undefined && !page.missing && !page.invalid;
      resolved.set(requested, {
        query: requested,
        title: page?.title ?? target.title,
        exists,
        redirected: target.redirected,
        fragment: target.fragment,
        disambiguation: page?.pageprops?.disambiguation !== undefined,
        wikidataId: exists ? (page?.pageprops?.wikibase_item ?? null) : null,
        pageImage:
          exists && page?.pageimage ? normalizeFileName(page.pageimage) : null,
      });
    }
    return resolved;
  }

  /**
   * REST summary. The REST API takes the title in the path, so it goes in as one percent-encoded
   * segment of a fixed base URL (never concatenated raw), and only titles that pass the title rule.
   */
  async getSummary(title: string): Promise<PageSummary | null> {
    if (!isSendableTitle(title) || title.startsWith('.')) {
      return null;
    }
    const endpoint = new URL(
      encodeURIComponent(title.replace(/ /g, '_')),
      REST_SUMMARY,
    ).toString();
    const body = await this.http.getJsonOrNull(endpoint);
    if (body === null) {
      return null;
    }
    const parsed = summarySchema.safeParse(body);
    if (!parsed.success) {
      return null;
    }
    return {
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      extract: parsed.data.extract ?? null,
    };
  }
}
