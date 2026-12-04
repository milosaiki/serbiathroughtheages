import { Injectable } from '@nestjs/common';
import type { MediaRole } from '@srb/contracts';
import {
  canonicalUploadUrl,
  isCommonsPageUrl,
  isFreeLicense,
  normalizeFileName,
  stripHtml,
} from '../../domain/media-rules.js';
import type { EntityRef } from '../../domain/sync-entity.js';
import type { CommonsImage } from '../ports/wikimedia.ports.js';
import type { NewMedia } from '../ports/repositories.port.js';
import type { RunLookups } from '../run-lookups.js';

export type ImageTarget = {
  readonly ref: EntityRef;
  readonly role: MediaRole;
  readonly file: string;
};

const MAX_TEXT = 500;

function plain(html: string | null): string | null {
  if (html === null) {
    return null;
  }
  const text = stripHtml(html).slice(0, MAX_TEXT);
  return text === '' ? null : text;
}

function httpUrlOrNull(url: string | null): string | null {
  if (url === null) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

/** Null when the file must not be stored: not an image, not free, or not hosted where we allow. */
function toMedia(target: ImageTarget, image: CommonsImage): NewMedia | null {
  const originalUrl = canonicalUploadUrl(image.url);
  const thumbUrl = canonicalUploadUrl(image.thumbUrl ?? image.url);
  if (originalUrl === null || thumbUrl === null || image.licenseShortName === null) {
    return null;
  }
  const acceptable =
    image.mime.startsWith('image/') &&
    isFreeLicense(image) &&
    isCommonsPageUrl(image.descriptionUrl) &&
    image.width > 0 &&
    image.height > 0;
  if (!acceptable) {
    return null;
  }
  return {
    entityType: target.ref.entityType,
    entityId: target.ref.entityId,
    role: target.role,
    file: image.file,
    sourceUrl: image.descriptionUrl,
    originalUrl,
    thumbUrl,
    width: image.width,
    height: image.height,
    license: stripHtml(image.licenseShortName).slice(0, 100),
    licenseUrl: httpUrlOrNull(image.licenseUrl),
    artist: plain(image.artistHtml),
    credit: plain(image.creditHtml),
  };
}

/**
 * Pipeline step 4: at most one Commons image per linked record and role (image, coat of arms, flag),
 * free files only. All roles' files go through one memoised lookup, chunked to WIKIMEDIA_BATCH.
 */
@Injectable()
export class ImageCollector {
  async collect(
    targets: readonly ImageTarget[],
    lookups: RunLookups,
  ): Promise<NewMedia[]> {
    const images = await lookups.commons(targets.map((t) => t.file));
    return targets.flatMap((target) => {
      const image = images.get(normalizeFileName(target.file));
      const media = image ? toMedia(target, image) : null;
      return media ? [media] : [];
    });
  }
}
