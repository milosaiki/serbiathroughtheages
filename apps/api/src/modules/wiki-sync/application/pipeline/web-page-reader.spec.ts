import { Readability } from '@mozilla/readability';
import { LEAD_HEADING, MAX_SECTION_CHARS } from '../../domain/article.js';
import {
  type WebPage,
  WebPageClient,
  WebPageError,
} from '../ports/web-page.port.js';
import { WebPageReader } from './web-page-reader.service.js';

class FakeClient extends WebPageClient {
  readonly requested: string[] = [];

  constructor(private readonly page: WebPage) {
    super();
  }

  fetchPage(url: string): Promise<WebPage> {
    this.requested.push(url);
    return Promise.resolve(this.page);
  }
}

function reader(page: Partial<WebPage> & Pick<WebPage, 'body'>) {
  const client = new FakeClient({
    url: 'https://history.example/stefan-dusan',
    contentType: 'text/html; charset=utf-8',
    ...page,
  });
  return { reader: new WebPageReader(client), client };
}

const LEAD =
  'Stefan Uroš IV Dušan, known as Dušan the Mighty, was the King of Serbia from 1331 and Emperor of the Serbs and Greeks from 1346 until his death in 1355. ' +
  'He conquered a large part of southeast Europe, becoming one of the most powerful monarchs of the era, and he enacted the constitution of the Serbian Empire, known as Dušan’s Code.';
const EARLY =
  'Dušan was the eldest son of King Stefan Dečanski and Theodora Smilets of Bulgaria. As a boy he spent years in exile in Constantinople with his father, ' +
  'where he learned the Greek language and came to know the customs of the Byzantine court, which later shaped how he governed his growing realm.';
const REFS =
  'Fine, John V. A. The Late Medieval Balkans. University of Michigan Press, 1994. Soulis, George Christos. The Serbs and Byzantium during the reign of Tsar Stephen Dušan.';

const ARTICLE_HTML = `<!DOCTYPE html><html><head><title>Stefan Dušan</title></head><body>
<nav><a href="/">Home</a> <a href="/menu">menu</a></nav>
<article>
  <p>${LEAD}</p>
  <h2>Early life</h2>
  <p>${EARLY}</p>
  <p>Second paragraph with <em>inline</em>   markup
     and line breaks.</p>
  <h2>References</h2>
  <p>${REFS}</p>
</article>
<footer>Copyright</footer>
</body></html>`;

async function failure(promise: Promise<unknown>): Promise<WebPageError> {
  const error = await promise.then(
    () => {
      throw new Error('expected a WebPageError');
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(WebPageError);
  return error as WebPageError;
}

describe('WebPageReader', () => {
  it('turns readable HTML into lead + h2 sections, dropping citation sections', async () => {
    const { reader: r, client } = reader({ body: ARTICLE_HTML });

    const article = await r.read('https://history.example/dusan');

    expect(client.requested).toEqual(['https://history.example/dusan']);
    expect(article.title).toBe('Stefan Dušan');
    expect(article.url).toBe('https://history.example/stefan-dusan');
    expect(article.links).toEqual([]);
    expect(article.sections.map((s) => s.heading)).toEqual([
      LEAD_HEADING,
      'Early life',
    ]);
    expect(article.sections[0]).toEqual({
      index: null,
      heading: LEAD_HEADING,
      text: LEAD,
      url: 'https://history.example/stefan-dusan',
    });
    expect(article.sections[1].text).toBe(
      `${EARLY}\nSecond paragraph with inline markup and line breaks.`,
    );
    const all = article.sections.map((s) => s.text).join('\n');
    expect(all).not.toContain('menu');
    expect(all).not.toContain('Copyright');
    expect(all).not.toContain('Late Medieval Balkans');
  });

  it('reads text/plain as one lead section titled by the host', async () => {
    const { reader: r } = reader({
      contentType: 'text/plain',
      body: 'Line one   with  spaces\r\n\r\n\r\n\r\nLine two\n',
    });
    const article = await r.read('https://history.example/notes.txt');
    expect(article.title).toBe('history.example');
    expect(article.sections).toEqual([
      {
        index: null,
        heading: LEAD_HEADING,
        text: 'Line one with spaces\n\nLine two',
        url: 'https://history.example/stefan-dusan',
      },
    ]);
  });

  it('caps each section like a Wikipedia section', async () => {
    const sentence = 'The Serbian Empire grew quickly under Dušan. ';
    const { reader: r } = reader({
      contentType: 'text/plain',
      body: sentence.repeat(
        Math.ceil((MAX_SECTION_CHARS * 2) / sentence.length),
      ),
    });
    const article = await r.read('https://history.example/long.txt');
    expect(article.sections[0].text.length).toBeLessThanOrEqual(
      MAX_SECTION_CHARS,
    );
  });

  it('fails with "empty" when nothing readable is left', async () => {
    const empty = await failure(
      reader({
        body: '<html><head><title>App</title></head><body><div id="root"></div></body></html>',
      }).reader.read('https://history.example/app'),
    );
    expect(empty.reason).toBe('empty');
    expect(empty.message).toBe(
      'no readable text (the page may need JavaScript)',
    );

    const blank = await failure(
      reader({ contentType: 'text/plain', body: '  \n\n ' }).reader.read(
        'https://history.example/blank.txt',
      ),
    );
    expect(blank.reason).toBe('empty');
  });

  it('turns 20k-deep nested divs into a "size" WebPageError, not a crash', async () => {
    const depth = 20_000;
    const body = `<html><body><article>${'<div>'.repeat(depth)}<p>${LEAD}</p>${'</div>'.repeat(depth)}</article></body></html>`;
    const error = await failure(
      reader({ body }).reader.read('https://history.example/deep'),
    );
    expect(error.reason).toBe('size');
    expect(error.message).toBe(
      'page is too large or too deeply nested to read',
    );
  });

  it('reads a page nested 100 deep, refuses one nested 200 deep', async () => {
    const nested = (depth: number) =>
      `<html><head><title>T</title></head><body><article>${'<div>'.repeat(depth)}<p>${LEAD}</p>${'</div>'.repeat(depth)}</article></body></html>`;
    const ok = await reader({ body: nested(100) }).reader.read(
      'https://history.example/ok',
    );
    expect(ok.sections[0].text).toBe(LEAD);
    const deep = await failure(
      reader({ body: nested(200) }).reader.read('https://history.example/deep'),
    );
    expect(deep.reason).toBe('size');
  });

  it.each([
    ['a stack overflow', new RangeError('Maximum call stack size exceeded')],
    [
      "Readability's element cap",
      new Error('Aborting parsing document; 60000 elements found'),
    ],
  ])(
    'maps %s inside Readability to a "size" WebPageError',
    async (_, thrown) => {
      const spy = vi
        .spyOn(Readability.prototype, 'parse')
        .mockImplementation(() => {
          throw thrown;
        });
      try {
        const error = await failure(
          reader({ body: ARTICLE_HTML }).reader.read(
            'https://history.example/x',
          ),
        );
        expect(error.reason).toBe('size');
        expect(error.message).toBe(
          'page is too large or too deeply nested to read',
        );
      } finally {
        spy.mockRestore();
      }
    },
  );

  it('refuses a page with more than 50 000 elements before Readability runs', async () => {
    const body = `<html><body>${'<p>x</p>'.repeat(50_001)}</body></html>`;
    const error = await failure(
      reader({ body }).reader.read('https://history.example/huge'),
    );
    expect(error.reason).toBe('size');
    expect(error.message).toBe(
      'page is too large or too deeply nested to read',
    );
  });

  it('keeps block and inline text structure with the iterative walk', async () => {
    const { reader: r } = reader({
      body: `<html><head><title>T</title></head><body><article><p>${LEAD}</p><div><p>${EARLY} <b>bold <i>nested</i></b> tail</p></div><h3>Later</h3><ul><li>${REFS}</li></ul></article></body></html>`,
    });
    const article = await r.read('https://history.example/structure');
    expect(article.sections.map((s) => s.heading)).toEqual([
      LEAD_HEADING,
      'Later',
    ]);
    expect(article.sections[0].text).toBe(`${LEAD}\n${EARLY} bold nested tail`);
    expect(article.sections[1].text).toBe(REFS);
  });
});
