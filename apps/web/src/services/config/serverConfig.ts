import "server-only";

// The only place in the web app that reads process.env. Values are read lazily so
// `next build` and `next start` each see their own environment.

const DEFAULT_REVALIDATE_SECONDS = 3600;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();

  if (!value) {
    return undefined;
  }

  return value;
}

/** Base URL of the NestJS api, without a trailing slash. */
export function apiUrl(): string {
  const value = readEnv("API_URL");

  if (!value) {
    throw new ConfigError("API_URL is not set. Point it at the api, e.g. API_URL=http://localhost:4000");
  }

  return value.replace(/\/+$/, "");
}

/** Public origin of the site, for canonical and hreflang URLs. Defaults to the local `next start` origin. */
export function siteUrl(): URL {
  const value = readEnv("SITE_URL") ?? "http://localhost:3000";

  try {
    return new URL(value);
  } catch {
    throw new ConfigError(`SITE_URL must be an absolute URL, e.g. https://srbijakrozvekove.rs, got "${value}"`);
  }
}

/** Data-cache lifetime of the atlas fetch, in seconds. */
export function contentRevalidateSeconds(): number {
  const value = readEnv("CONTENT_REVALIDATE_SECONDS");

  if (value === undefined) {
    return DEFAULT_REVALIDATE_SECONDS;
  }

  const seconds = Number(value);

  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new ConfigError(`CONTENT_REVALIDATE_SECONDS must be a positive integer, got "${value}"`);
  }

  return seconds;
}

/** Shared secret for POST /api/revalidate; undefined when unset. */
export function revalidateSecret(): string | undefined {
  return readEnv("REVALIDATE_SECRET");
}
