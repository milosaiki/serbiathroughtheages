// The one HTTP client for every Wikimedia request (docs/wiki-sync.md, "Being a polite Wikimedia client"):
// User-Agent with contact info, maxlag=5 on Action API calls, at most 2 concurrent requests per host,
// a 15 s timeout, exponential backoff with jitter on 429/503/maxlag honouring Retry-After (4 attempts),
// and a host allowlist that redirects are checked against too. Parameters always go through URLSearchParams.

import { HostLimiters } from './host-limiter.js';

export const WIKIMEDIA_HOSTS = [
  'en.wikipedia.org',
  'www.wikidata.org',
  'commons.wikimedia.org',
] as const;

export type PoliteHttpOptions = {
  /** Null when unconfigured: every request is refused. */
  readonly userAgent: string | null;
  readonly allowedHosts: readonly string[];
  readonly timeoutMs: number;
  readonly maxAttempts: number;
  readonly perHostConcurrency: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly maxBodyBytes: number;
};

export const DEFAULT_HTTP_OPTIONS: Omit<PoliteHttpOptions, 'userAgent'> = {
  allowedHosts: WIKIMEDIA_HOSTS,
  timeoutMs: 15_000,
  maxAttempts: 4,
  perHostConcurrency: 2,
  baseDelayMs: 1_000,
  maxDelayMs: 60_000,
  maxBodyBytes: 40 * 1024 * 1024,
};

export type HttpDeps = {
  readonly fetch: typeof fetch;
  readonly sleep: (ms: number) => Promise<void>;
  readonly random: () => number;
  readonly now: () => number;
};

const DEFAULT_DEPS: HttpDeps = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
  now: Date.now,
};

const MAX_REDIRECTS = 3;

/** A request that will not succeed by retrying (4xx, bad host, bad body) or ran out of attempts. */
export class WikimediaRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'WikimediaRequestError';
  }
}

type Outcome =
  | { kind: 'ok'; body: unknown }
  | { kind: 'retry'; reason: string; retryAfterMs: number | null }
  | { kind: 'notFound' };

function label(url: URL): string {
  return `${url.hostname}${url.pathname}`;
}

export class PoliteHttpClient {
  private readonly limiters: HostLimiters;

  constructor(
    private readonly options: PoliteHttpOptions,
    private readonly deps: HttpDeps = DEFAULT_DEPS,
  ) {
    this.limiters = new HostLimiters(options.perHostConcurrency);
  }

  /** MediaWiki Action API GET (format=json, formatversion=2, maxlag=5). */
  actionApi(
    endpoint: string,
    params: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    return this.getJson(endpoint, {
      ...params,
      format: 'json',
      formatversion: '2',
      maxlag: '5',
      errorformat: 'plaintext',
    });
  }

  /** GET returning parsed JSON; null on 404. `endpoint` is a fixed URL; values only ever go in as parameters. */
  async getJsonOrNull(
    endpoint: string,
    params: Readonly<Record<string, string>> = {},
  ): Promise<unknown> {
    return this.request(this.buildUrl(endpoint, params), true);
  }

  async getJson(
    endpoint: string,
    params: Readonly<Record<string, string>> = {},
  ): Promise<unknown> {
    return this.request(this.buildUrl(endpoint, params), false);
  }

  private buildUrl(
    endpoint: string,
    params: Readonly<Record<string, string>>,
  ): URL {
    const url = new URL(endpoint);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    this.assertAllowed(url);
    return url;
  }

  private assertAllowed(url: URL): void {
    if (
      url.protocol !== 'https:' ||
      !this.options.allowedHosts.includes(url.hostname) ||
      url.port !== '' ||
      url.username !== ''
    ) {
      throw new WikimediaRequestError(
        `Host not allowed: ${url.hostname}`,
        null,
      );
    }
  }

  private async request(url: URL, nullOn404: boolean): Promise<unknown> {
    const userAgent = this.options.userAgent;
    if (userAgent === null) {
      throw new WikimediaRequestError(
        'WIKI_USER_AGENT is not configured',
        null,
      );
    }
    let lastReason = 'no attempt made';
    for (let attempt = 1; attempt <= this.options.maxAttempts; attempt += 1) {
      const outcome = await this.limiters
        .for(url.hostname)
        .run(() => this.attempt(url, userAgent));
      if (outcome.kind === 'ok') {
        return outcome.body;
      }
      if (outcome.kind === 'notFound') {
        if (nullOn404) {
          return null;
        }
        throw new WikimediaRequestError(`${label(url)}: HTTP 404`, 404);
      }
      lastReason = outcome.reason;
      if (attempt < this.options.maxAttempts) {
        await this.deps.sleep(this.delay(attempt, outcome.retryAfterMs));
      }
    }
    throw new WikimediaRequestError(
      `${label(url)}: ${lastReason} after ${this.options.maxAttempts} attempts`,
      null,
    );
  }

  /** Exponential backoff with jitter; never shorter than Retry-After; capped. */
  delay(attempt: number, retryAfterMs: number | null): number {
    const exponential = this.options.baseDelayMs * 2 ** (attempt - 1);
    const jittered = exponential + this.deps.random() * exponential * 0.5;
    return Math.min(
      this.options.maxDelayMs,
      Math.max(jittered, retryAfterMs ?? 0),
    );
  }

  private async attempt(url: URL, userAgent: string): Promise<Outcome> {
    let response: Response;
    try {
      response = await this.fetchFollowingRedirects(url, userAgent);
    } catch (error) {
      if (error instanceof WikimediaRequestError) {
        throw error;
      }
      const reason =
        error instanceof Error && error.name === 'TimeoutError'
          ? 'timed out'
          : 'network error';
      return { kind: 'retry', reason, retryAfterMs: null };
    }
    if (response.status === 429 || response.status === 503) {
      return {
        kind: 'retry',
        reason: `HTTP ${response.status}`,
        retryAfterMs: this.retryAfter(response),
      };
    }
    if (response.status === 404) {
      return { kind: 'notFound' };
    }
    if (!response.ok) {
      throw new WikimediaRequestError(
        `${label(url)}: HTTP ${response.status}`,
        response.status,
      );
    }
    const body = await this.readJson(response, url);
    if (isMaxlagError(body)) {
      return {
        kind: 'retry',
        reason: 'maxlag',
        retryAfterMs: this.retryAfter(response) ?? 5_000,
      };
    }
    return { kind: 'ok', body };
  }

  private async fetchFollowingRedirects(
    start: URL,
    userAgent: string,
  ): Promise<Response> {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await this.deps.fetch(url, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      const location = response.headers.get('location');
      if (
        response.status < 300 ||
        response.status >= 400 ||
        location === null
      ) {
        return response;
      }
      url = new URL(location, url);
      this.assertAllowed(url);
    }
    throw new WikimediaRequestError(
      `${label(start)}: too many redirects`,
      null,
    );
  }

  private async readJson(response: Response, url: URL): Promise<unknown> {
    const text = await response.text();
    if (text.length > this.options.maxBodyBytes) {
      throw new WikimediaRequestError(
        `${label(url)}: response too large`,
        response.status,
      );
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new WikimediaRequestError(
        `${label(url)}: response is not JSON`,
        response.status,
      );
    }
  }

  /** Retry-After as seconds or an HTTP date, in milliseconds. */
  private retryAfter(response: Response): number | null {
    const header = response.headers.get('retry-after');
    if (header === null) {
      return null;
    }
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return seconds * 1000;
    }
    const date = Date.parse(header);
    return Number.isNaN(date) ? null : Math.max(0, date - this.deps.now());
  }
}

function isMaxlagError(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const { error, errors } = body as {
    error?: { code?: unknown };
    errors?: { code?: unknown }[];
  };
  if (error?.code === 'maxlag') {
    return true;
  }
  return Array.isArray(errors) && errors.some((e) => e.code === 'maxlag');
}
