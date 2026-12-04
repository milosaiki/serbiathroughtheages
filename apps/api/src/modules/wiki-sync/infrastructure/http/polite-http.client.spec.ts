import {
  DEFAULT_HTTP_OPTIONS,
  type HttpDeps,
  PoliteHttpClient,
  WikimediaRequestError,
} from './polite-http.client.js';

type Call = { url: string; headers: Record<string, string> };

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function client(
  responses: (() => Response | Promise<Response>)[],
  options: Partial<typeof DEFAULT_HTTP_OPTIONS> = {},
) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const queue = [...responses];
  const deps: HttpDeps = {
    fetch: (input, init) => {
      calls.push({
        url:
          input instanceof URL
            ? input.toString()
            : typeof input === 'string'
              ? input
              : input.url,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      const next = queue.shift();
      return next
        ? Promise.resolve(next())
        : Promise.reject(new Error('no more responses'));
    },
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    random: () => 0,
    now: () => Date.parse('2026-11-15T10:00:00Z'),
  };
  const http = new PoliteHttpClient(
    {
      ...DEFAULT_HTTP_OPTIONS,
      userAgent: 'Test/1.0 (https://example.org)',
      ...options,
    },
    deps,
  );
  return { http, calls, sleeps };
}

describe('PoliteHttpClient', () => {
  it('sends the User-Agent, maxlag=5 and the parameters as query parameters', async () => {
    const { http, calls } = client([() => json({ ok: true })]);

    await http.actionApi('https://en.wikipedia.org/w/api.php', {
      action: 'query',
      titles: 'A&B|C D',
    });

    const url = new URL(calls[0].url);
    expect(calls[0].headers['User-Agent']).toBe(
      'Test/1.0 (https://example.org)',
    );
    expect(url.searchParams.get('maxlag')).toBe('5');
    expect(url.searchParams.get('format')).toBe('json');
    expect(url.searchParams.get('titles')).toBe('A&B|C D');
    expect(url.pathname).toBe('/w/api.php');
  });

  it('refuses hosts outside the allowlist, including on redirects', async () => {
    const { http } = client([
      () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://evil.example/x' },
        }),
    ]);

    await expect(http.getJson('https://example.org/w/api.php')).rejects.toThrow(
      'Host not allowed: example.org',
    );
    await expect(
      http.getJson('https://en.wikipedia.org/api/rest_v1/page/summary/X'),
    ).rejects.toThrow('Host not allowed: evil.example');
  });

  it('retries 429/503 with backoff, honouring Retry-After', async () => {
    const { http, calls, sleeps } = client([
      () => json({}, 429, { 'retry-after': '7' }),
      () => json({}, 503),
      () => json({ done: true }),
    ]);

    await expect(
      http.getJson('https://www.wikidata.org/w/api.php'),
    ).resolves.toEqual({ done: true });
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([7000, 2000]); // max(1 s backoff, Retry-After 7 s), then 2 s
  });

  it('treats a maxlag API error as retryable', async () => {
    const { http, sleeps } = client([
      () =>
        json(
          {
            errors: [{ code: 'maxlag', text: 'Waiting for a database server' }],
          },
          200,
          { 'retry-after': '5' },
        ),
      () => json({ query: {} }),
    ]);
    await expect(
      http.actionApi('https://commons.wikimedia.org/w/api.php', {}),
    ).resolves.toEqual({ query: {} });
    expect(sleeps).toEqual([5000]);
  });

  it('gives up after 4 attempts', async () => {
    const { http, calls } = client(
      Array.from({ length: 5 }, () => () => json({}, 503)),
    );
    const error = await http
      .getJson('https://en.wikipedia.org/w/api.php')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WikimediaRequestError);
    expect((error as Error).message).toBe(
      'en.wikipedia.org/w/api.php: HTTP 503 after 4 attempts',
    );
    expect(calls).toHaveLength(4);
  });

  it('does not retry other client errors, and returns null for 404 when asked', async () => {
    const { http, calls } = client([() => json({}, 400), () => json({}, 404)]);
    await expect(
      http.getJson('https://en.wikipedia.org/w/api.php'),
    ).rejects.toThrow('HTTP 400');
    await expect(
      http.getJsonOrNull('https://en.wikipedia.org/api/rest_v1/page/summary/X'),
    ).resolves.toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('runs at most 2 requests per host at a time', async () => {
    let active = 0;
    let peak = 0;
    const slow = async (): Promise<Response> => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return json({});
    };
    const { http } = client(Array.from({ length: 6 }, () => slow));
    await Promise.all(
      Array.from({ length: 6 }, () =>
        http.getJson('https://en.wikipedia.org/w/api.php'),
      ),
    );
    expect(peak).toBe(2);
  });

  it('refuses every request without a User-Agent', async () => {
    const { http, calls } = client([() => json({})], {
      userAgent: null,
    } as Partial<typeof DEFAULT_HTTP_OPTIONS>);
    await expect(
      http.getJson('https://en.wikipedia.org/w/api.php'),
    ).rejects.toThrow('WIKI_USER_AGENT is not configured');
    expect(calls).toEqual([]);
  });
});
