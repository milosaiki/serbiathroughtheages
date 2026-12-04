// PORT: fetching an arbitrary admin-supplied web page (docs/superpowers/specs/2026-11-15-sources-and-entity-sync-design.md §5).
// Pages are untrusted. The adapter enforces https-only, the private-address guard, robots.txt, size,
// type and time limits; callers only see the final page or a WebPageError.

export type WebPage = {
  /** Final URL after redirects. */
  readonly url: string;
  readonly contentType: string;
  readonly body: string;
};

export type WebPageErrorReason =
  'blocked' | 'robots' | 'http' | 'type' | 'size' | 'timeout' | 'empty';

/** A page that cannot be used. The message is safe to show admins (no secrets, no internals). */
export class WebPageError extends Error {
  constructor(
    message: string,
    readonly reason: WebPageErrorReason,
  ) {
    super(message);
    this.name = 'WebPageError';
  }
}

export abstract class WebPageClient {
  /** Rejects with WebPageError for every expected failure. */
  abstract fetchPage(url: string): Promise<WebPage>;
}
