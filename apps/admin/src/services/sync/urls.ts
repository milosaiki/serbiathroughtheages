// Guards for URLs that arrive from the sync job (Wikipedia, Wikidata, Commons, Claude drafts).
// Every value is untrusted: render only what passes, and only as an href/src, never as markup.

const IMAGE_HOST = "upload.wikimedia.org";
const LINK_HOSTS = new Set(["www.wikidata.org", "commons.wikimedia.org"]);
const WIKIPEDIA_SUFFIX = ".wikipedia.org";
/** License deeds (CC BY-SA, CC0) live on creativecommons.org; Commons links the rest to wiki pages. */
const LICENSE_HOSTS = new Set(["creativecommons.org"]);

function parseHttps(value: unknown): URL | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") {
    return null;
  }

  return url;
}

function isWikipediaHost(host: string): boolean {
  if (!host.endsWith(WIKIPEDIA_SUFFIX)) {
    return false;
  }

  const sub = host.slice(0, -WIKIPEDIA_SUFFIX.length);

  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(sub);
}

function isLinkHost(host: string): boolean {
  return LINK_HOSTS.has(host) || isWikipediaHost(host);
}

/** `https://upload.wikimedia.org/...` only; anything else → null (render no image). */
export function safeImageUrl(value: unknown): string | null {
  const url = parseHttps(value);

  if (!url || url.hostname !== IMAGE_HOST) {
    return null;
  }

  return url.href;
}

/** `https:` links to `*.wikipedia.org`, `www.wikidata.org` or `commons.wikimedia.org`; anything else → null. */
export function safeSourceUrl(value: unknown): string | null {
  const url = parseHttps(value);

  if (!url || !isLinkHost(url.hostname)) {
    return null;
  }

  return url.href;
}

/** License deed links: the source hosts plus creativecommons.org. */
export function safeLicenseUrl(value: unknown): string | null {
  const url = parseHttps(value);

  if (!url) {
    return null;
  }

  if (!isLinkHost(url.hostname) && !LICENSE_HOSTS.has(url.hostname)) {
    return null;
  }

  return url.href;
}

/**
 * Any plain `https:` page (no credentials, default port): source URLs the admin added, and the
 * pages Claude drafted text from. Rendered only as an external link with rel="noopener noreferrer".
 */
export function safeExternalUrl(value: unknown): string | null {
  const url = parseHttps(value);

  if (!url || url.hostname === "") {
    return null;
  }

  return url.href;
}

/** "https://www.britannica.com/biography/Lazar" → "britannica.com"; null when it is not a URL. */
export function hostOf(value: string): string | null {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.hostname === "") {
    return null;
  }

  return url.hostname.replace(/^www\./, "");
}

/** Site name for a link that passed `safeSourceUrl`, for "Open on …" labels. */
export function sourceSiteName(safeUrl: string): string {
  const host = new URL(safeUrl).hostname;

  if (host === "www.wikidata.org") {
    return "Wikidata";
  }

  if (host === "commons.wikimedia.org") {
    return "Wikimedia Commons";
  }

  return "Wikipedia";
}

/** Wikidata entity page for a `Q123` id; null for anything that is not a plain item id. */
export function wikidataUrl(id: unknown): string | null {
  if (typeof id !== "string" || !/^Q[1-9]\d{0,11}$/.test(id)) {
    return null;
  }

  return `https://www.wikidata.org/wiki/${id}`;
}

/** Image alt text from a Commons file name: no extension, underscores as spaces. */
export function altFromFile(file: string): string {
  const base = file.replace(/^File:/i, "").replace(/\.[a-z0-9]{2,5}$/i, "");
  const text = base.replace(/_/g, " ").replace(/\s+/g, " ").trim();

  return text.length > 0 ? text : "Image from Wikimedia Commons";
}

/**
 * True when a `wikiLinkSetSchema`-parsed title is still a link: the schema turns English article
 * URLs into titles, so this is another language's page, a non-article page or a scheme-less paste.
 */
export function isUnresolvedWikipediaLink(title: string): boolean {
  const value = title.trim();

  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) || /^(?:[a-z0-9-]+\.)*wikipedia\.org(?:\/|$)/i.test(value);
}
