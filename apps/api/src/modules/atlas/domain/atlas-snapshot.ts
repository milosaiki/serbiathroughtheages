import { createHash } from 'node:crypto';
import { type Atlas, type Locale, localizeAtlas } from '@srb/contracts';

/** One locale's serialized atlas. `version` is a content hash, so identical content always yields the same version. */
export type AtlasEdition = { readonly json: string; readonly version: string };

/**
 * An immutable view of the whole stored atlas (translations included). Each locale's edition is
 * localized and serialized once, on first request, and then reused until the snapshot is replaced.
 */
export class AtlasSnapshot {
  private readonly editions = new Map<Locale, AtlasEdition>();

  private constructor(readonly atlas: Atlas) {}

  static of(atlas: Atlas): AtlasSnapshot {
    return new AtlasSnapshot(atlas);
  }

  edition(locale: Locale): AtlasEdition {
    const cached = this.editions.get(locale);
    if (cached) {
      return cached;
    }
    const json = JSON.stringify(localizeAtlas(this.atlas, locale));
    const version = createHash('sha256').update(json).digest('base64url');
    const edition = { json, version };
    this.editions.set(locale, edition);
    return edition;
  }
}
