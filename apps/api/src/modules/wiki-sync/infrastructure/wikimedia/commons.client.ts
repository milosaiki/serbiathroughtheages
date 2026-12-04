import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  type CommonsImage,
  CommonsClient,
  WIKIMEDIA_BATCH,
} from '../../application/ports/wikimedia.ports.js';
import { normalizeFileName } from '../../domain/media-rules.js';
import { PoliteHttpClient } from '../http/polite-http.client.js';
import {
  followTitle,
  isSendableTitle,
  normalizedSchema,
  parseApiResponse,
  redirectsSchema,
} from './api-response.js';

const API = 'https://commons.wikimedia.org/w/api.php';
/** Commons serves thumbnails from standard size buckets; 960 is one of them. */
const THUMB_WIDTH = '960';

const metaValue = z
  .object({ value: z.union([z.string(), z.number(), z.boolean()]) })
  .optional();

const responseSchema = z.object({
  query: z
    .object({
      normalized: normalizedSchema,
      redirects: redirectsSchema,
      pages: z
        .array(
          z.object({
            title: z.string(),
            missing: z.boolean().optional(),
            imageinfo: z
              .array(
                z.object({
                  url: z.string(),
                  descriptionurl: z.string(),
                  thumburl: z.string().optional(),
                  width: z.number(),
                  height: z.number(),
                  mime: z.string(),
                  extmetadata: z
                    .object({
                      LicenseShortName: metaValue,
                      LicenseUrl: metaValue,
                      Artist: metaValue,
                      Credit: metaValue,
                      NonFree: metaValue,
                    })
                    .optional(),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

function text(
  meta: { value: string | number | boolean } | undefined,
): string | null {
  if (meta === undefined) {
    return null;
  }
  const value = String(meta.value).trim();
  return value === '' ? null : value;
}

/** ADAPTER: Commons `imageinfo` (url|size|mime|extmetadata, standard ~960 px thumbnails). */
@Injectable()
export class CommonsApiClient extends CommonsClient {
  constructor(private readonly http: PoliteHttpClient) {
    super();
  }

  async getImages(
    files: readonly string[],
  ): Promise<Map<string, CommonsImage>> {
    const names = [
      ...new Set(files.map(normalizeFileName).filter(isSendableTitle)),
    ];
    if (names.length > WIKIMEDIA_BATCH) {
      throw new Error(`getImages takes at most ${WIKIMEDIA_BATCH} files`);
    }
    if (names.length === 0) {
      return new Map();
    }
    const body = await this.http.actionApi(API, {
      action: 'query',
      titles: names.map((name) => `File:${name}`).join('|'),
      redirects: '1',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: THUMB_WIDTH,
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Credit|NonFree',
      iiextmetadatalanguage: 'en',
    });
    const query = parseApiResponse(
      body,
      responseSchema,
      'Commons imageinfo',
    ).query;
    const pages = new Map((query?.pages ?? []).map((p) => [p.title, p]));
    const images = new Map<string, CommonsImage>();
    for (const name of names) {
      const page = pages.get(
        followTitle(`File:${name}`, query?.normalized, query?.redirects).title,
      );
      const info = page && !page.missing ? page.imageinfo?.[0] : undefined;
      if (!info) {
        continue;
      }
      const meta = info.extmetadata;
      images.set(name, {
        file: name,
        descriptionUrl: info.descriptionurl,
        url: info.url,
        thumbUrl: info.thumburl ?? null,
        width: info.width,
        height: info.height,
        mime: info.mime,
        licenseShortName: text(meta?.LicenseShortName),
        licenseUrl: text(meta?.LicenseUrl),
        nonFree: text(meta?.NonFree)?.toLowerCase() === 'true',
        artistHtml: text(meta?.Artist),
        creditHtml: text(meta?.Credit),
      });
    }
    return images;
  }
}
