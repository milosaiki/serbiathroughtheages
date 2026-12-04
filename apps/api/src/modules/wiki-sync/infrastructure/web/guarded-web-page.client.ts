// The one HTTP client for admin-supplied source URLs (spec 2026-11-15-sources-and-entity-sync-design.md
// §5). Pages are untrusted and the api sits next to Postgres, so every hop is checked: https only,
// default port, no userinfo, no local names, and every resolved address must be public. The real
// connection resolves through a lookup that re-validates each address, so a DNS answer that changes
// between the check and the connect (rebinding) is refused too. robots.txt is honoured; type, size
// (2 MB) and time (15 s per request, 40 s per page including robots.txt, DNS and every redirect)
// are capped; at most 2 concurrent requests per host.

import { lookup as dnsLookup, promises as dns } from 'node:dns';
import type { LookupAddress, LookupOptions } from 'node:dns';
import type { LookupFunction } from 'node:net';
import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { Agent, fetch as undiciFetch } from 'undici';
import { AppConfig } from '../../../../shared/config/app-config.js';
import {
  type WebPage,
  WebPageClient,
  WebPageError,
} from '../../application/ports/web-page.port.js';
import { checkUrl, isPublicAddress } from '../../domain/address-guard.js';
import { isAllowedByRobots } from '../../domain/robots.js';
import { HostLimiters } from '../http/host-limiter.js';

export const WEB_PAGE_LIMITS = {
  /** Per request (one hop). */
  timeoutMs: 15_000,
  /** One deadline per fetchPage, shared by DNS, robots.txt, host-slot waits and every hop. */
  overallTimeoutMs: 40_000,
  maxBodyBytes: 2 * 1024 * 1024,
  /** RFC 9309 asks crawlers to parse at least 500 KiB. */
  maxRobotsBytes: 512 * 1024,
  maxRedirects: 3,
  perHostConcurrency: 2,
  /** RFC 9309: a cached robots.txt should not be used for more than 24 hours. */
  robotsTtlMs: 24 * 60 * 60 * 1000,
  /** Origins whose robots.txt is cached; the oldest entry is evicted past this. */
  maxRobotsOrigins: 1000,
} as const;

const ACCEPTED_TYPES = ['text/html', 'application/xhtml+xml', 'text/plain'];
const ACCEPT_HEADER = 'text/html,application/xhtml+xml,text/plain;q=0.9';
const DECODABLE_CHARSETS = new Set([
  'utf-8',
  'utf8',
  'iso-8859-1',
  'latin1',
  'windows-1252',
]);

export type WebFetchInit = {
  readonly method: 'GET';
  readonly redirect: 'manual';
  readonly headers: Readonly<Record<string, string>>;
  readonly signal: AbortSignal;
};

type ByteChunk =
  | { readonly done: true; readonly value?: unknown }
  | { readonly done: false; readonly value: Uint8Array };

/**
 * The slice of a fetch Response this client reads. Structural on purpose: undici's Response and the
 * global (DOM-typed) Response declare different ReadableStream types, and both must fit.
 */
export type WebFetchResponse = {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body: {
    getReader(): {
      read(): Promise<ByteChunk>;
      cancel(): Promise<void>;
    };
    cancel(): Promise<void>;
  } | null;
};

export type ResolvedAddress = {
  readonly address: string;
  readonly family: number;
};

export type WebPageDeps = {
  /** Must connect only to addresses that pass `isPublicAddress` (the default pins via `guardedLookup`). */
  readonly fetch: (
    url: string,
    init: WebFetchInit,
  ) => Promise<WebFetchResponse>;
  readonly lookup: (hostname: string) => Promise<readonly ResolvedAddress[]>;
  readonly now: () => number;
  /** An AbortSignal that fires after `ms` (default AbortSignal.timeout). Tests shorten time with it. */
  readonly timeout?: (ms: number) => AbortSignal;
  readonly close?: () => Promise<void>;
};

/** Optional DI token, for tests: replaces the network, DNS and clock. */
export const WEB_PAGE_DEPS = Symbol('WEB_PAGE_DEPS');

/** Raised inside the connect-time lookup; surfaces as the `cause` of undici's "fetch failed". */
export class BlockedAddressError extends Error {
  readonly code = 'ERR_BLOCKED_ADDRESS';

  constructor(hostname: string) {
    super(`${hostname} resolves to a private or reserved address`);
    this.name = 'BlockedAddressError';
  }
}

type LookupAll = (
  hostname: string,
  options: LookupOptions & { all: true },
  callback: (
    error: NodeJS.ErrnoException | null,
    addresses: LookupAddress[],
  ) => void,
) => void;

/**
 * A `net.connect` lookup that refuses the whole answer if any address is not public. Used as the
 * undici Agent's `connect.lookup`, so the socket only ever opens to an address validated here.
 */
export function guardedLookup(resolve: LookupAll = dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        callback(error, '');
        return;
      }
      if (
        addresses.length === 0 ||
        addresses.some((a) => !isPublicAddress(a.address))
      ) {
        callback(new BlockedAddressError(hostname), '');
        return;
      }
      if (options.all === true) {
        callback(null, addresses);
        return;
      }
      callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

function defaultDeps(): WebPageDeps {
  const agent = new Agent({ connect: { lookup: guardedLookup() } });
  return {
    fetch: (url, init) =>
      undiciFetch(url, {
        method: init.method,
        redirect: init.redirect,
        headers: init.headers,
        signal: init.signal,
        dispatcher: agent,
      }),
    lookup: (hostname) =>
      dns.lookup(hostname, { all: true, order: 'verbatim' }),
    now: Date.now,
    close: () => agent.close(),
  };
}

function hostLabel(url: URL): string {
  return url.hostname;
}

function causes(error: unknown): unknown[] {
  const chain: unknown[] = [];
  let current: unknown = error;
  while (current !== undefined && current !== null && chain.length < 5) {
    chain.push(current);
    current = current instanceof Error ? current.cause : undefined;
  }
  return chain;
}

/** Maps a thrown fetch/stream error to the admin-facing WebPageError. */
function toWebPageError(error: unknown, url: URL): WebPageError {
  const chain = causes(error);
  const known = chain.find((e) => e instanceof WebPageError);
  if (known instanceof WebPageError) {
    return known;
  }
  if (chain.some((e) => e instanceof BlockedAddressError)) {
    return new WebPageError(
      `${hostLabel(url)} resolves to a private or reserved address`,
      'blocked',
    );
  }
  if (chain.some((e) => e instanceof Error && e.name === 'TimeoutError')) {
    return new WebPageError(`${hostLabel(url)} timed out`, 'timeout');
  }
  return new WebPageError(`${hostLabel(url)}: network error`, 'http');
}

function charsetOf(contentType: string): string {
  const match = /;\s*charset\s*=\s*"?([^";\s]+)"?/i.exec(contentType);
  const charset = match?.[1].toLowerCase() ?? 'utf-8';
  return DECODABLE_CHARSETS.has(charset) ? charset : 'utf-8';
}

async function cancel(response: WebFetchResponse): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

/** Reads at most `max` bytes; more is a 'size' error (the stream is cancelled, not drained). */
async function readCapped(
  response: WebFetchResponse,
  max: number,
  url: URL,
): Promise<Uint8Array> {
  const tooLarge = () =>
    new WebPageError(
      `${hostLabel(url)}: the page is larger than ${Math.round(max / 1024 / 1024)} MB`,
      'size',
    );
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) {
    await cancel(response);
    throw tooLarge();
  }
  if (response.body === null) {
    return new Uint8Array();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * `work`, unless the page deadline fires first: then a 'timeout' WebPageError. Work that cannot take
 * a signal (DNS, a host-slot wait, a shared robots.txt fetch) is raced this way; the abandoned
 * promise settles on its own (requests carry the deadline in their signal, so they abort too).
 */
function beforeDeadline<T>(
  work: Promise<T>,
  deadline: AbortSignal,
  url: URL,
): Promise<T> {
  const timedOut = () =>
    new WebPageError(`${hostLabel(url)} timed out`, 'timeout');
  if (deadline.aborted) {
    work.catch(() => undefined);
    return Promise.reject(timedOut());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(timedOut());
    deadline.addEventListener('abort', onAbort, { once: true });
    work.then(
      (value) => {
        deadline.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        deadline.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

type Hop =
  | { readonly kind: 'redirect'; readonly location: string }
  | { readonly kind: 'response'; readonly response: WebFetchResponse };

type RobotsEntry = {
  readonly expiresAt: number;
  readonly body: Promise<string | null>;
};

@Injectable()
export class GuardedWebPageClient
  extends WebPageClient
  implements OnModuleDestroy
{
  private readonly deps: WebPageDeps;
  private readonly limiters = new HostLimiters(
    WEB_PAGE_LIMITS.perHostConcurrency,
  );
  /** robots.txt per origin; null = none usable (missing, non-2xx, unreachable) = everything allowed. */
  private readonly robots = new Map<string, RobotsEntry>();

  constructor(
    private readonly config: AppConfig,
    @Optional() @Inject(WEB_PAGE_DEPS) deps?: WebPageDeps,
  ) {
    super();
    this.deps = deps ?? defaultDeps();
  }

  async onModuleDestroy(): Promise<void> {
    await this.deps.close?.();
  }

  async fetchPage(rawUrl: string): Promise<WebPage> {
    const userAgent = this.userAgent();
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new WebPageError('Not a valid URL', 'blocked');
    }
    const deadline = this.timeout(WEB_PAGE_LIMITS.overallTimeoutMs);
    for (let hop = 0; hop <= WEB_PAGE_LIMITS.maxRedirects; hop += 1) {
      await this.assertSafe(url, deadline);
      if (!(await this.robotsAllow(url, userAgent, deadline))) {
        throw new WebPageError('robots.txt disallows this page', 'robots');
      }
      const current = url;
      const page = await beforeDeadline(
        this.limiters
          .for(current.host)
          .run(() => this.fetchHop(current, userAgent, deadline)),
        deadline,
        current,
      );
      if (page.kind === 'page') {
        return page.page;
      }
      url = this.resolveLocation(page.location, current);
    }
    throw new WebPageError(
      `Too many redirects (more than ${WEB_PAGE_LIMITS.maxRedirects})`,
      'http',
    );
  }

  private timeout(ms: number): AbortSignal {
    return this.deps.timeout ? this.deps.timeout(ms) : AbortSignal.timeout(ms);
  }

  /** One request's signal: its own timeout, or the page's deadline, whichever fires first. */
  private hopSignal(deadline: AbortSignal): AbortSignal {
    return AbortSignal.any([this.timeout(WEB_PAGE_LIMITS.timeoutMs), deadline]);
  }

  private userAgent(): string {
    const userAgent = this.config.wikiSync.userAgent;
    if (userAgent === null) {
      throw new WebPageError('WIKI_USER_AGENT is not configured', 'blocked');
    }
    return userAgent;
  }

  private resolveLocation(location: string, base: URL): URL {
    try {
      return new URL(location, base);
    } catch {
      throw new WebPageError(`${hostLabel(base)}: invalid redirect`, 'http');
    }
  }

  /** URL rules, then DNS (raced against the deadline): every address the host resolves to must be public. */
  private async assertSafe(url: URL, deadline: AbortSignal): Promise<void> {
    const reason = checkUrl(url);
    if (reason !== null) {
      throw new WebPageError(`${url.hostname}: ${reason}`, 'blocked');
    }
    const host = url.hostname.startsWith('[')
      ? url.hostname.slice(1, -1)
      : url.hostname;
    if (isPublicAddress(host)) {
      return; // a public IP literal: nothing to resolve
    }
    let addresses: readonly ResolvedAddress[];
    try {
      addresses = await beforeDeadline(this.deps.lookup(host), deadline, url);
    } catch (error) {
      if (error instanceof WebPageError) {
        throw error; // the deadline
      }
      throw new WebPageError(`${url.hostname}: host not found`, 'http');
    }
    if (
      addresses.length === 0 ||
      addresses.some((a) => !isPublicAddress(a.address))
    ) {
      throw new WebPageError(
        `${url.hostname} resolves to a private or reserved address`,
        'blocked',
      );
    }
  }

  /** One request. Redirects come back for the caller to re-check; the body is read inside the host slot. */
  private async fetchHop(
    url: URL,
    userAgent: string,
    deadline: AbortSignal,
  ): Promise<
    | { readonly kind: 'page'; readonly page: WebPage }
    | { readonly kind: 'redirect'; readonly location: string }
  > {
    const signal = this.hopSignal(deadline);
    try {
      const hop = await this.send(url, userAgent, ACCEPT_HEADER, signal);
      if (hop.kind === 'redirect') {
        return hop;
      }
      const { response } = hop;
      if (response.status < 200 || response.status >= 300) {
        await cancel(response);
        throw new WebPageError(
          `${hostLabel(url)}: HTTP ${response.status}`,
          'http',
        );
      }
      const contentType = (response.headers.get('content-type') ?? '')
        .trim()
        .toLowerCase();
      if (!ACCEPTED_TYPES.some((type) => contentType.startsWith(type))) {
        await cancel(response);
        throw new WebPageError(
          `${hostLabel(url)}: unsupported content type ${contentType === '' ? '(none)' : contentType.split(';')[0]}`,
          'type',
        );
      }
      const bytes = await readCapped(
        response,
        WEB_PAGE_LIMITS.maxBodyBytes,
        url,
      );
      const body = new TextDecoder(charsetOf(contentType)).decode(bytes);
      return {
        kind: 'page',
        page: { url: url.toString(), contentType, body },
      };
    } catch (error) {
      throw toWebPageError(error, url);
    }
  }

  private async send(
    url: URL,
    userAgent: string,
    accept: string,
    signal: AbortSignal,
  ): Promise<Hop> {
    const response = await this.deps.fetch(url.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': userAgent, Accept: accept },
      signal,
    });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location !== null) {
      await cancel(response);
      return { kind: 'redirect', location };
    }
    return { kind: 'response', response };
  }

  /**
   * The robots.txt fetch is shared through the cache, so it runs under its own deadline (one
   * caller's deadline must not cache an aborted fetch as "allowed" for everyone); each caller only
   * waits for it until its own page deadline.
   */
  private async robotsAllow(
    url: URL,
    userAgent: string,
    deadline: AbortSignal,
  ): Promise<boolean> {
    const key = url.origin;
    const now = this.deps.now();
    let entry = this.robots.get(key);
    if (entry === undefined || entry.expiresAt <= now) {
      entry = {
        expiresAt: now + WEB_PAGE_LIMITS.robotsTtlMs,
        body: this.fetchRobots(new URL('/robots.txt', url), userAgent),
      };
      this.cacheRobots(key, entry);
    }
    const robotsTxt = await beforeDeadline(entry.body, deadline, url);
    return (
      robotsTxt === null ||
      isAllowedByRobots(robotsTxt, userAgent, `${url.pathname}${url.search}`)
    );
  }

  /** Insert or refresh (moving it to the newest end), evicting the oldest origins past the cap. */
  private cacheRobots(key: string, entry: RobotsEntry): void {
    this.robots.delete(key);
    this.robots.set(key, entry);
    for (const oldest of this.robots.keys()) {
      if (this.robots.size <= WEB_PAGE_LIMITS.maxRobotsOrigins) {
        break;
      }
      this.robots.delete(oldest);
    }
  }

  /** robots.txt through the same guard. Anything other than a 2xx body (incl. errors) → null (allowed). */
  private async fetchRobots(
    start: URL,
    userAgent: string,
  ): Promise<string | null> {
    const deadline = this.timeout(WEB_PAGE_LIMITS.overallTimeoutMs);
    try {
      let url = start;
      for (let hop = 0; hop <= WEB_PAGE_LIMITS.maxRedirects; hop += 1) {
        await this.assertSafe(url, deadline);
        const current = url;
        const result = await this.limiters.for(current.host).run(async () => {
          const signal = this.hopSignal(deadline);
          const sent = await this.send(
            current,
            userAgent,
            'text/plain',
            signal,
          );
          if (sent.kind === 'redirect') {
            return sent;
          }
          if (sent.response.status < 200 || sent.response.status >= 300) {
            await cancel(sent.response);
            return null;
          }
          const bytes = await readCapped(
            sent.response,
            WEB_PAGE_LIMITS.maxRobotsBytes,
            current,
          );
          return new TextDecoder('utf-8').decode(bytes);
        });
        if (result === null || typeof result === 'string') {
          return result;
        }
        url = new URL(result.location, current);
      }
      return null;
    } catch {
      return null;
    }
  }
}
