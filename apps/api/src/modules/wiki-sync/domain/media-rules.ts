// Image rules: only free files, only served from upload.wikimedia.org.

function hasHttpsHost(url: string, host: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === host &&
      parsed.port === '' &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

/** The one host image URLs may point at. */
export function isUploadWikimediaUrl(url: string): boolean {
  return hasHttpsHost(url, 'upload.wikimedia.org');
}

const UPLOAD_HOST = 'upload.wikimedia.org';
/** Commons now hands out thumbnails on this host; upload.wikimedia.org serves the very same paths. */
const THUMB_HOST = 'thumb.wikimedia.org';

/**
 * The URL to store for an image Commons returned: tracking parameters (utm_*) removed, and a
 * thumb.wikimedia.org thumbnail path mapped to the same path on upload.wikimedia.org. Null when the
 * result is not an https upload.wikimedia.org URL, so nothing else is ever stored.
 */
export function canonicalUploadUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.hostname === THUMB_HOST &&
    parsed.pathname.startsWith('/wikipedia/')
  ) {
    parsed.hostname = UPLOAD_HOST;
  }
  // Copied first: deleting while iterating URLSearchParams skips entries.
  const keys = Array.from(parsed.searchParams.keys());
  for (const key of keys) {
    if (key.startsWith('utm_')) {
      parsed.searchParams.delete(key);
    }
  }
  const clean = parsed.toString();
  return isUploadWikimediaUrl(clean) ? clean : null;
}

/** Commons file description pages, used as the attribution link. */
export function isCommonsPageUrl(url: string): boolean {
  return hasHttpsHost(url, 'commons.wikimedia.org');
}

export type LicenseInfo = {
  readonly licenseShortName: string | null;
  readonly nonFree: boolean;
};

const FREE_LICENSE =
  /^(public domain|pd(\s|-|$)|cc0|cc[\s-]?by(\s|-|$)|cc[\s-]?by[\s-]sa|gfdl|gpl|lgpl|fal|free art licen[cs]e|attribution|copyrighted free use|no restrictions|ogl)/i;
const NOT_FREE =
  /non[\s-]?free|fair[\s-]?use|\bnc\b|\bnd\b|all rights reserved/i;

/** Free (Commons-compatible) licenses only. Non-free, fair-use and unrecognised licenses are rejected. */
export function isFreeLicense(info: LicenseInfo): boolean {
  const name = info.licenseShortName?.trim() ?? '';
  if (info.nonFree || name === '' || NOT_FREE.test(name)) {
    return false;
  }
  return FREE_LICENSE.test(name);
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntity(entity: string, code: string): string {
  if (/^#x/i.test(code)) {
    return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
  }
  if (code.startsWith('#')) {
    return String.fromCodePoint(Number(code.slice(1)));
  }
  return NAMED_ENTITIES[code.toLowerCase()] ?? entity;
}

/** Elements hidden with `display: none` or the `hidden` attribute, content included. */
const HIDDEN_ELEMENT =
  /<([a-z][a-z0-9]*)\b[^>]*(?:style\s*=\s*["'][^"']*display\s*:\s*none[^"']*["']|\shidden(?=[\s=>]))[^>]*>[\s\S]*?<\/\1>/gi;

/** "Unknown author Unknown author" → "Unknown author": one phrase written twice. */
function dedupeRepeat(text: string): string {
  const words = text.split(' ');
  if (words.length < 2 || words.length % 2 !== 0) {
    return text;
  }
  const half = words.slice(0, words.length / 2).join(' ');
  return half === words.slice(words.length / 2).join(' ') ? half : text;
}

/**
 * Plain text from Commons' HTML metadata (artist, credit). Commons repeats names in hidden
 * (`display: none`) spans for machine readers; those are dropped with their content, and an exact
 * whole-string repeat is collapsed. Stored and rendered as text only.
 */
export function stripHtml(html: string): string {
  const text = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(HIDDEN_ELEMENT, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, decodeEntity)
    .replace(/\s+/g, ' ')
    .trim();
  return dedupeRepeat(text);
}

/** Commons file name: "File:" prefix dropped, underscores as spaces, first letter upper-case. */
export function normalizeFileName(file: string): string {
  const name = file
    .replace(/^(file|image):/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}
