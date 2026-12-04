import { Injectable } from '@nestjs/common';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import {
  capSectionText,
  isSkippedHeading,
  LEAD_HEADING,
} from '../../domain/article.js';
import {
  type WebPage,
  WebPageClient,
  WebPageError,
} from '../ports/web-page.port.js';
import type { ReadArticle, ReadSection } from './article-reader.service.js';

const NO_READABLE_TEXT = 'no readable text (the page may need JavaScript)';

const SECTION_HEADINGS = new Set(['h2', 'h3']);

/** Elements whose text forms its own line. Anything else is inline and joins the surrounding text. */
const BLOCK_ELEMENTS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
]);

const IGNORED_ELEMENTS = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'math',
  'iframe',
]);

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

type Draft = { heading: string; lines: string[] };

type Visit =
  { readonly kind: 'node'; readonly node: Node } | { readonly kind: 'leave' };

/** Readability's own element cap (it counts with getElementsByTagName('*')). */
export const MAX_ELEMENTS_TO_PARSE = 50_000;

/**
 * Deepest element nesting we hand to Readability. Its cost grows much faster than linearly with
 * depth (1 000 nested divs take seconds, 2 000 about a minute), while real pages stay well under
 * 100 (Lighthouse already flags 32). With both caps the worst case measured about 3 s.
 */
export const MAX_ELEMENT_DEPTH = 128;

const TOO_LARGE = 'page is too large or too deeply nested to read';

/**
 * Whether the document has more than MAX_ELEMENTS_TO_PARSE elements or nests deeper than
 * MAX_ELEMENT_DEPTH, checked iteratively and stopping at the first breach. linkedom returns an
 * empty list for getElementsByTagName('*'), so Readability's own `maxElemsToParse` check never
 * fires on this DOM; this is the check that does.
 */
function exceedsLimits(root: Element): boolean {
  const stack: { element: Element; depth: number }[] = [
    { element: root, depth: 1 },
  ];
  let count = 0;
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    count += 1;
    if (count > MAX_ELEMENTS_TO_PARSE || next.depth > MAX_ELEMENT_DEPTH) {
      return true;
    }
    for (const child of Array.from(next.element.children)) {
      stack.push({ element: child, depth: next.depth + 1 });
    }
  }
  return false;
}

/** Readability's "Aborting parsing document; N elements found". */
function isTooManyElements(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.startsWith('Aborting parsing document')
  );
}

/** Splits readable HTML into sections on h2/h3; text before the first heading is the lead. */
function sectionsOf(contentHtml: string): Draft[] {
  const { document } = parseHTML(
    `<!DOCTYPE html><html><body>${contentHtml}</body></html>`,
  );
  const drafts: Draft[] = [{ heading: LEAD_HEADING, lines: [] }];
  let inline = '';
  const flush = () => {
    const line = collapse(inline);
    if (line !== '') {
      drafts[drafts.length - 1].lines.push(line);
    }
    inline = '';
  };
  // Iterative document-order walk with an explicit stack (an untrusted page can nest deeper than
  // the call stack). A block element flushes on entry and on exit: its 'leave' marker is pushed
  // below its children, so it pops after all of them.
  const stack: Visit[] = [];
  const pushChildren = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (let i = children.length - 1; i >= 0; i -= 1) {
      stack.push({ kind: 'node', node: children[i] });
    }
  };
  pushChildren(document.body);
  for (let visit = stack.pop(); visit !== undefined; visit = stack.pop()) {
    if (visit.kind === 'leave') {
      flush();
      continue;
    }
    const child = visit.node;
    if (child.nodeType === TEXT_NODE) {
      inline += child.textContent ?? '';
      continue;
    }
    if (child.nodeType !== ELEMENT_NODE) {
      continue;
    }
    const tag = child.nodeName.toLowerCase();
    if (IGNORED_ELEMENTS.has(tag)) {
      continue;
    }
    if (SECTION_HEADINGS.has(tag)) {
      const heading = collapse(child.textContent ?? '');
      if (heading !== '') {
        flush();
        drafts.push({ heading, lines: [] });
      }
      continue;
    }
    if (BLOCK_ELEMENTS.has(tag)) {
      flush();
      stack.push({ kind: 'leave' });
    }
    pushChildren(child);
  }
  flush();
  return drafts;
}

function plainTextOf(body: string): string {
  return body
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function readHtml(page: WebPage): { title: string | null; drafts: Draft[] } {
  try {
    return readHtmlUnguarded(page);
  } catch (error) {
    // A stack overflow (deep nesting inside Readability's recursion) or the element cap: the page
    // is unusable, not a crash of the run.
    if (error instanceof RangeError || isTooManyElements(error)) {
      throw new WebPageError(TOO_LARGE, 'size');
    }
    throw error;
  }
}

function readHtmlUnguarded(page: WebPage): {
  title: string | null;
  drafts: Draft[];
} {
  const { document } = parseHTML(page.body);
  if (exceedsLimits(document.documentElement)) {
    throw new WebPageError(TOO_LARGE, 'size');
  }
  // linkedom's parseHTML is typed as returning a DOM Window, so `document` already satisfies
  // Readability's `Document` parameter; no cast needed. Readability mutates the document.
  const article = new Readability(document, {
    maxElemsToParse: MAX_ELEMENTS_TO_PARSE,
  }).parse();
  if (article === null || typeof article.content !== 'string') {
    throw new WebPageError(NO_READABLE_TEXT, 'empty');
  }
  const title = collapse(article.title ?? '');
  return {
    title: title === '' ? null : title,
    drafts: sectionsOf(article.content),
  };
}

/**
 * Pipeline step 1 for a web source: the page as plain-text sections shaped like a Wikipedia
 * article (ReadArticle), minus the non-history sections, each capped like a Wikipedia section.
 */
@Injectable()
export class WebPageReader {
  constructor(private readonly client: WebPageClient) {}

  async read(url: string): Promise<ReadArticle> {
    const page = await this.client.fetchPage(url);
    const finalUrl = new URL(page.url);
    const { title, drafts } = page.contentType.startsWith('text/plain')
      ? {
          title: null,
          drafts: [{ heading: LEAD_HEADING, lines: [plainTextOf(page.body)] }],
        }
      : readHtml(page);
    const sections: ReadSection[] = drafts
      .map((draft) => ({
        heading: draft.heading,
        text: draft.lines.join('\n').trim(),
      }))
      .filter(
        (section) =>
          !isSkippedHeading(section.heading) && section.text.length > 0,
      )
      .map((section) => ({
        index: null,
        heading: section.heading,
        text: capSectionText(section.text),
        url: page.url,
      }));
    if (sections.length === 0) {
      throw new WebPageError(NO_READABLE_TEXT, 'empty');
    }
    return {
      title: title ?? finalUrl.hostname,
      url: page.url,
      links: [],
      sections,
    };
  }
}
