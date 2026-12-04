import type { LookupAddress } from 'node:dns';
import { testConfig } from '../../../../../test/support/wiki-sync-fixtures.js';
import { WebPageError } from '../../application/ports/web-page.port.js';
import {
  BlockedAddressError,
  GuardedWebPageClient,
  guardedLookup,
  WEB_PAGE_LIMITS,
  type ResolvedAddress,
  type WebFetchInit,
  type WebFetchResponse,
  type WebPageDeps,
} from './guarded-web-page.client.js';

type Handler = (
  url: string,
  init: WebFetchInit,
) => Response | Promise<Response>;

const PUBLIC: readonly ResolvedAddress[] = [
  { address: '93.184.215.14', family: 4 },
];

function html(body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
  });
}

function redirect(location: string, status = 302): Response {
  return new Response(null, { status, headers: { location } });
}

function setup(
  pages: Record<string, Handler>,
  options: {
    dns?: Record<string, readonly ResolvedAddress[]>;
    lookup?: WebPageDeps['lookup'];
    userAgent?: string | null;
    /** Overrides the 40 s page deadline (the 15 s per-request timeout stays). */
    overallMs?: number;
  } = {},
) {
  const calls: { url: string; init: WebFetchInit }[] = [];
  const deps: WebPageDeps = {
    fetch: async (url, init): Promise<WebFetchResponse> => {
      calls.push({ url, init });
      const handler = pages[url];
      if (handler) {
        return handler(url, init);
      }
      return new Response('not found', { status: 404 });
    },
    lookup:
      options.lookup ??
      ((hostname) => Promise.resolve(options.dns?.[hostname] ?? PUBLIC)),
    now: () => Date.parse('2026-11-15T10:00:00Z'),
    timeout: (ms) =>
      AbortSignal.timeout(
        ms === WEB_PAGE_LIMITS.overallTimeoutMs &&
          options.overallMs !== undefined
          ? options.overallMs
          : ms,
      ),
  };
  const config = testConfig(
    options.userAgent === undefined ? {} : { userAgent: options.userAgent },
  );
  const client = new GuardedWebPageClient(config, deps);
  const pageCalls = () => calls.filter((c) => !c.url.endsWith('/robots.txt'));
  return { client, calls, pageCalls };
}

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

describe('GuardedWebPageClient', () => {
  it('returns the final URL and the decoded body after a redirect', async () => {
    const { client, pageCalls } = setup({
      'https://example.org/old': () => redirect('/new?x=1', 301),
      'https://example.org/new?x=1': () => html('<p>Zdravo, Dušan</p>'),
    });

    const page = await client.fetchPage('https://example.org/old');

    expect(page).toEqual({
      url: 'https://example.org/new?x=1',
      contentType: 'text/html; charset=utf-8',
      body: '<p>Zdravo, Dušan</p>',
    });
    const headers = pageCalls()[0].init.headers;
    expect(headers['User-Agent']).toBe(
      'SrbijaKrozVekove-test/0.1 (https://example.org)',
    );
    expect(headers.Accept).toBe(
      'text/html,application/xhtml+xml,text/plain;q=0.9',
    );
    expect(pageCalls()[0].init.redirect).toBe('manual');
  });

  it('decodes a windows-1252 page by its charset', async () => {
    const { client } = setup({
      'https://example.org/': () =>
        new Response(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), {
          headers: { 'content-type': 'text/plain; charset=windows-1252' },
        }),
    });
    await expect(
      client.fetchPage('https://example.org/'),
    ).resolves.toMatchObject({
      body: 'café',
    });
  });

  it('rejects a redirect to a private address before requesting it', async () => {
    const { client, calls } = setup({
      'https://example.org/': () => redirect('https://127.0.0.1/admin'),
    });
    const error = await failure(client.fetchPage('https://example.org/'));
    expect(error.reason).toBe('blocked');
    expect(calls.some((c) => c.url.includes('127.0.0.1'))).toBe(false);
  });

  it('rejects a redirect to plain http', async () => {
    const { client } = setup({
      'https://example.org/': () => redirect('http://example.org/'),
    });
    const error = await failure(client.fetchPage('https://example.org/'));
    expect(error.reason).toBe('blocked');
    expect(error.message).toBe('example.org: only https URLs are allowed');
  });

  it('rejects a host that resolves to a private address, without fetching', async () => {
    const { client, calls } = setup(
      { 'https://intranet.example/': () => html('secret') },
      {
        dns: {
          'intranet.example': [
            { address: '93.184.215.14', family: 4 },
            { address: '10.0.0.5', family: 4 },
          ],
        },
      },
    );
    const error = await failure(client.fetchPage('https://intranet.example/'));
    expect(error.reason).toBe('blocked');
    expect(error.message).toBe(
      'intranet.example resolves to a private or reserved address',
    );
    expect(calls).toEqual([]);
  });

  it('honours robots.txt, fetching it once per host', async () => {
    const { client, calls } = setup({
      'https://example.org/robots.txt': () =>
        new Response('User-agent: *\nDisallow: /private', {
          headers: { 'content-type': 'text/plain' },
        }),
      'https://example.org/public': () => html('<p>ok</p>'),
    });
    const error = await failure(
      client.fetchPage('https://example.org/private/x'),
    );
    expect(error.reason).toBe('robots');
    expect(error.message).toBe('robots.txt disallows this page');
    await expect(
      client.fetchPage('https://example.org/public'),
    ).resolves.toBeDefined();
    expect(calls.filter((c) => c.url.endsWith('/robots.txt'))).toHaveLength(1);
  });

  it('treats an unreachable robots.txt as allowing everything', async () => {
    const { client } = setup({
      'https://example.org/robots.txt': () => {
        throw new TypeError('fetch failed');
      },
      'https://example.org/a': () => html('<p>ok</p>'),
    });
    await expect(
      client.fetchPage('https://example.org/a'),
    ).resolves.toMatchObject({
      body: '<p>ok</p>',
    });
  });

  it('caps the body at 2 MB', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1).fill(0x61);
    const fits = new Uint8Array(2 * 1024 * 1024).fill(0x61);
    const { client } = setup({
      'https://example.org/fits': () =>
        new Response(fits, { headers: { 'content-type': 'text/plain' } }),
      'https://example.org/big': () =>
        new Response(big, { headers: { 'content-type': 'text/html' } }),
      'https://example.org/declared': () =>
        new Response('x', {
          headers: {
            'content-type': 'text/html',
            'content-length': `${big.length}`,
          },
        }),
    });
    const page = await client.fetchPage('https://example.org/fits');
    expect(page.body).toHaveLength(fits.length);
    const streamed = await failure(client.fetchPage('https://example.org/big'));
    expect(streamed.reason).toBe('size');
    expect(streamed.message).toBe('example.org: the page is larger than 2 MB');
    const declared = await failure(
      client.fetchPage('https://example.org/declared'),
    );
    expect(declared.reason).toBe('size');
  });

  it('refuses content types other than HTML and plain text', async () => {
    const { client } = setup({
      'https://example.org/img': () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'content-type': 'image/png' },
        }),
    });
    const error = await failure(client.fetchPage('https://example.org/img'));
    expect(error.reason).toBe('type');
    expect(error.message).toBe(
      'example.org: unsupported content type image/png',
    );
  });

  it('reports non-2xx statuses', async () => {
    const { client } = setup({});
    const error = await failure(
      client.fetchPage('https://example.org/missing'),
    );
    expect(error.reason).toBe('http');
    expect(error.message).toBe('example.org: HTTP 404');
  });

  it('follows at most 3 redirects', async () => {
    const { client, pageCalls } = setup({
      'https://example.org/0': () => redirect('/1'),
      'https://example.org/1': () => redirect('/2'),
      'https://example.org/2': () => redirect('/3'),
      'https://example.org/3': () => redirect('/4'),
      'https://example.org/4': () => html('<p>too far</p>'),
    });
    const error = await failure(client.fetchPage('https://example.org/0'));
    expect(error.reason).toBe('http');
    expect(error.message).toBe('Too many redirects (more than 3)');
    expect(pageCalls()).toHaveLength(4);

    await expect(
      client.fetchPage('https://example.org/1'),
    ).resolves.toMatchObject({
      url: 'https://example.org/4',
    });
  });

  it('maps timeouts and connect-time blocks to their reasons', async () => {
    const timeout = new DOMException(
      'The operation timed out.',
      'TimeoutError',
    );
    const { client } = setup({
      'https://example.org/slow': () => {
        throw timeout;
      },
      'https://example.org/rebound': () => {
        throw new TypeError('fetch failed', {
          cause: new BlockedAddressError('example.org'),
        });
      },
    });
    expect(
      (await failure(client.fetchPage('https://example.org/slow'))).reason,
    ).toBe('timeout');
    expect(
      (await failure(client.fetchPage('https://example.org/rebound'))).reason,
    ).toBe('blocked');
  });

  it('shares one page deadline across redirect hops, each under its own request timeout', async () => {
    let started = 0;
    const slowRedirect =
      (location: string): Handler =>
      (_url, init) => {
        started += 1;
        return new Promise<Response>((resolve, reject) => {
          const timer = setTimeout(() => resolve(redirect(location)), 40);
          init.signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(init.signal.reason);
          });
        });
      };
    const { client } = setup(
      {
        'https://example.org/0': slowRedirect('/1'),
        'https://example.org/1': slowRedirect('/2'),
        'https://example.org/2': slowRedirect('/3'),
        'https://example.org/3': () => html('<p>late</p>'),
      },
      { overallMs: 100 },
    );
    const error = await failure(client.fetchPage('https://example.org/0'));
    expect(error.reason).toBe('timeout');
    expect(error.message).toBe('example.org timed out');
    expect(started).toBeLessThan(4);
  });

  it('races a hanging DNS lookup against the page deadline', async () => {
    const { client, calls } = setup(
      { 'https://slow-dns.example/': () => html('<p>ok</p>') },
      {
        lookup: () => new Promise<readonly ResolvedAddress[]>(() => undefined),
        overallMs: 30,
      },
    );
    const error = await failure(client.fetchPage('https://slow-dns.example/'));
    expect(error.reason).toBe('timeout');
    expect(error.message).toBe('slow-dns.example timed out');
    expect(calls).toEqual([]);
  });

  it('stops waiting for a hanging robots.txt at the page deadline', async () => {
    const { client, pageCalls } = setup(
      {
        'https://example.org/robots.txt': () =>
          new Promise<Response>(() => undefined),
        'https://example.org/a': () => html('<p>ok</p>'),
      },
      { overallMs: 30 },
    );
    const error = await failure(client.fetchPage('https://example.org/a'));
    expect(error.reason).toBe('timeout');
    expect(pageCalls()).toEqual([]);
  });

  it(`keeps robots.txt for at most ${WEB_PAGE_LIMITS.maxRobotsOrigins} origins, evicting the oldest`, async () => {
    const pages: Record<string, Handler> = {};
    const origins = WEB_PAGE_LIMITS.maxRobotsOrigins + 1;
    for (let i = 0; i < origins; i += 1) {
      pages[`https://h${i}.example/`] = () => html('<p>ok</p>');
    }
    const { client, calls } = setup(pages);
    const robotsFetches = (host: string) =>
      calls.filter((c) => c.url === `https://${host}/robots.txt`).length;

    for (let i = 0; i < origins; i += 1) {
      await client.fetchPage(`https://h${i}.example/`);
    }

    // The 1001st origin evicted h0, the oldest; h1 and the newest are still cached.
    await client.fetchPage('https://h1.example/');
    await client.fetchPage(`https://h${origins - 1}.example/`);
    expect(robotsFetches('h1.example')).toBe(1);
    expect(robotsFetches(`h${origins - 1}.example`)).toBe(1);
    await client.fetchPage('https://h0.example/');
    expect(robotsFetches('h0.example')).toBe(2);
  });

  it('refuses every request without a User-Agent', async () => {
    const { client, calls } = setup({}, { userAgent: null });
    const error = await failure(client.fetchPage('https://example.org/'));
    expect(error.message).toBe('WIKI_USER_AGENT is not configured');
    expect(calls).toEqual([]);
  });

  it('runs at most 2 requests per host at a time', async () => {
    let active = 0;
    let peak = 0;
    const slow: Handler = async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return html('<p>ok</p>');
    };
    const pages: Record<string, Handler> = {};
    for (let i = 0; i < 6; i += 1) {
      pages[`https://example.org/${i}`] = slow;
    }
    const { client } = setup(pages);
    await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        client.fetchPage(`https://example.org/${i}`),
      ),
    );
    expect(peak).toBe(2);
  });
});

describe('guardedLookup (connect-time pinning)', () => {
  function resolveTo(addresses: LookupAddress[]) {
    return (
      _hostname: string,
      _options: object,
      callback: (
        error: NodeJS.ErrnoException | null,
        addresses: LookupAddress[],
      ) => void,
    ) => callback(null, addresses);
  }

  function run(
    addresses: LookupAddress[],
    all: boolean,
  ): Promise<{ error: Error | null; address: unknown; family?: number }> {
    return new Promise((resolve) => {
      guardedLookup(resolveTo(addresses))(
        'example.org',
        { all },
        (error, address, family) => resolve({ error, address, family }),
      );
    });
  }

  it('refuses an answer that contains any private address (DNS rebinding)', async () => {
    const result = await run(
      [
        { address: '93.184.215.14', family: 4 },
        { address: '127.0.0.1', family: 4 },
      ],
      false,
    );
    expect(result.error).toBeInstanceOf(BlockedAddressError);
  });

  it('passes public answers through in the shape net.connect asked for', async () => {
    const addresses = [
      { address: '93.184.215.14', family: 4 },
      { address: '2606:2800:21f:cb07:6820:80da:af6b:8b2c', family: 6 },
    ];
    await expect(run(addresses, false)).resolves.toEqual({
      error: null,
      address: '93.184.215.14',
      family: 4,
    });
    await expect(run(addresses, true)).resolves.toMatchObject({
      error: null,
      address: addresses,
    });
  });
});
