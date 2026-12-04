// The atlas's images: one visible Commons image per (entity, role), with a small thumbnail URL.
// Pure, framework-free.
import type { Atlas, AtlasImage, MediaImage } from '@srb/contracts';
import { isUploadWikimediaUrl } from '../../wiki-sync/domain/media-rules.js';

/** Width of the standard Commons thumbnail used for avatars and badges. */
export const SMALL_WIDTH = 250;

/** Thumbnail names Commons builds from the bare file name; longer names become "thumbnail.<ext>". */
const MAX_THUMB_SOURCE_BYTES = 150;

/** Raster formats whose thumbnail keeps the file name; SVG thumbnails are PNGs. */
const SAME_NAME_THUMB = /\.(jpe?g|png|gif|webp)$/i;
const SVG = /\.svg$/i;

/** ".../thumb/a/ab/File.jpg/960px-File.jpg" (any query string split off first). */
const THUMB_LAST_SEGMENT = /^(\d+)px-(.+)$/;
/** "https://upload.wikimedia.org/wikipedia/commons/a/ab/File.jpg": an original, not a thumbnail. */
const ORIGINAL =
  /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[a-z0-9.-]+)\/([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)$/;

function byteLength(encodedName: string): number {
  try {
    return new TextEncoder().encode(decodeURIComponent(encodedName)).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function swappedThumbWidth(url: string): string | null {
  const queryAt = url.search(/[?#]/);
  const path = queryAt === -1 ? url : url.slice(0, queryAt);
  const rest = queryAt === -1 ? '' : url.slice(queryAt);
  if (!path.includes('/thumb/')) {
    return null;
  }
  const slash = path.lastIndexOf('/');
  const match = THUMB_LAST_SEGMENT.exec(path.slice(slash + 1));
  if (!match) {
    return null;
  }
  if (Number(match[1]) <= SMALL_WIDTH) {
    return url;
  }
  return `${path.slice(0, slash + 1)}${SMALL_WIDTH}px-${match[2]}${rest}`;
}

function thumbOfOriginal(url: string, width: number): string | null {
  const match = ORIGINAL.exec(url);
  if (!match) {
    return null;
  }
  const [, base, a, ab, name] = match;
  if (
    width <= SMALL_WIDTH ||
    !ab.startsWith(a) ||
    byteLength(name) > MAX_THUMB_SOURCE_BYTES
  ) {
    return url;
  }
  const thumbName = SVG.test(name)
    ? `${name}.png`
    : SAME_NAME_THUMB.test(name)
      ? name
      : null;
  if (thumbName === null) {
    return url;
  }
  return `${base}/thumb/${a}/${ab}/${name}/${SMALL_WIDTH}px-${thumbName}`;
}

/**
 * The 250px standard Commons thumbnail for a stored image URL, keeping its URL-encoding exactly:
 * - a thumbnail (".../thumb/.../<n>px-<name>") with n > 250 gets "250px-<name>";
 * - an original wider than 250px gets ".../thumb/<a>/<ab>/<File>/250px-<File>" (SVG: "250px-<File>.png");
 * - anything else (already small, other formats, unrecognised paths, very long names) returns `url`.
 * Always an upload.wikimedia.org URL: falls back to `url` otherwise.
 */
export function smallImageUrl(url: string, width: number): string {
  const small = swappedThumbWidth(url) ?? thumbOfOriginal(url, width) ?? url;
  return isUploadWikimediaUrl(small) ? small : url;
}

/** What the atlas needs of a stored media row. `fetchedAt` is ISO 8601, so string order is time order. */
export type AtlasMediaRow = Pick<
  MediaImage,
  | 'entityType'
  | 'entityId'
  | 'role'
  | 'file'
  | 'sourceUrl'
  | 'thumbUrl'
  | 'width'
  | 'height'
  | 'license'
  | 'licenseUrl'
  | 'artist'
  | 'hidden'
  | 'fetchedAt'
>;

type AtlasRecords = Omit<Atlas, 'images'>;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function knownRecords(atlas: AtlasRecords): Set<string> {
  const key = (type: string, id: string) => `${type}:${id}`;
  return new Set([
    ...atlas.eras.map((r) => key('eras', r.id)),
    ...atlas.people.map((r) => key('people', r.id)),
    ...atlas.battles.map((r) => key('battles', r.id)),
    ...atlas.dynasties.map((r) => key('dynasties', r.id)),
    ...atlas.cities.map((r) => key('cities', r.id)),
    ...atlas.places.map((r) => key('places', r.id)),
  ]);
}

/**
 * At most one image per (entityType, entityId, role): visible rows of records still in the atlas,
 * the most recently fetched (then the lowest file name) winning. Each sync run refreshes `fetchedAt`
 * only on the files Wikidata still names, so a changed P18/P94/P41 choice replaces the old image on
 * the next run. Ordered by entityType, entityId, role (plain string order).
 */
export function toAtlasImages(
  media: readonly AtlasMediaRow[],
  atlas: AtlasRecords,
): AtlasImage[] {
  const known = knownRecords(atlas);
  const winners = new Map<string, AtlasMediaRow>();
  for (const row of media) {
    if (row.hidden || !known.has(`${row.entityType}:${row.entityId}`)) {
      continue;
    }
    const slot = `${row.entityType}\u0000${row.entityId}\u0000${row.role}`;
    const current = winners.get(slot);
    if (
      !current ||
      compare(row.fetchedAt, current.fetchedAt) > 0 ||
      (row.fetchedAt === current.fetchedAt &&
        compare(row.file, current.file) < 0)
    ) {
      winners.set(slot, row);
    }
  }
  return [...winners.values()]
    .sort(
      (a, b) =>
        compare(a.entityType, b.entityType) ||
        compare(a.entityId, b.entityId) ||
        compare(a.role, b.role),
    )
    .map((row) => ({
      entityType: row.entityType,
      entityId: row.entityId,
      role: row.role,
      url: row.thumbUrl,
      smallUrl: smallImageUrl(row.thumbUrl, row.width),
      width: row.width,
      height: row.height,
      sourceUrl: row.sourceUrl,
      license: row.license,
      licenseUrl: row.licenseUrl,
      artist: row.artist,
    }));
}
