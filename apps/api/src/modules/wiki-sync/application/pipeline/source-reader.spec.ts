import { FakeWebPageClient } from '../../../../../test/support/wiki-sync-fakes.js';
import { wikiWorld } from '../../../../../test/support/wiki-sync-fixtures.js';
import { ArticleReader, type ReadArticle } from './article-reader.service.js';
import {
  InvalidWikipediaTitleError,
  SourceReader,
} from './source-reader.service.js';
import { WebPageReader } from './web-page-reader.service.js';

function setup() {
  const articles = new ArticleReader(wikiWorld().wikipedia);
  const read = vi.spyOn(articles, 'read').mockResolvedValue({
    title: 'T',
    url: 'https://en.wikipedia.org/wiki/T',
    links: [],
    sections: [],
  } satisfies ReadArticle);
  const reader = new SourceReader(
    articles,
    new WebPageReader(new FakeWebPageClient()),
  );
  return { reader, read };
}

describe('SourceReader', () => {
  it('reads a Wikipedia URL through MediaWiki by its decoded title', async () => {
    const { reader, read } = setup();
    await reader.read('https://en.wikipedia.org/wiki/Stefan_Du%C5%A1an');
    expect(read).toHaveBeenCalledWith('Stefan Dušan');
  });

  it.each([
    'https://en.wikipedia.org/wiki/%7BTemplate%7D',
    'https://en.wikipedia.org/wiki/A%7CB',
    'https://en.wikipedia.org/wiki/%5B%5BLink%5D%5D',
    'https://en.wikipedia.org/wiki/%20%20',
    `https://en.wikipedia.org/wiki/${'a'.repeat(256)}`,
  ])(
    'refuses %s with a readable error, without calling MediaWiki',
    async (url) => {
      const { reader, read } = setup();
      await expect(reader.read(url)).rejects.toThrow(
        InvalidWikipediaTitleError,
      );
      await expect(reader.read(url)).rejects.toThrow(
        'the Wikipedia URL does not name a valid article title',
      );
      expect(read).not.toHaveBeenCalled();
    },
  );
});
