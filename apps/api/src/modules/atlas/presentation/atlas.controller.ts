import { Controller, Get, Headers, Query, Res } from '@nestjs/common';
import { isLocale, type Locale, LOCALES } from '@srb/contracts';
import type { Response } from 'express';
import { ValidationError } from '../../../shared/errors/domain-errors.js';
import { GetAtlasUseCase } from '../application/get-atlas.use-case.js';

const CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300';

/** `?locale=` is optional and defaults to English, the authored text, for clients that predate it. */
export function parseLocale(value: unknown): Locale {
  if (value === undefined) {
    return 'en';
  }
  if (!isLocale(value)) {
    throw new ValidationError('Validation failed', [
      { path: 'locale', message: `Use one of: ${LOCALES.join(', ')}` },
    ]);
  }
  return value;
}

/** If-None-Match uses weak comparison (RFC 9110 13.1.2): ignore any W/ prefix, honour `*` and lists. */
export function matchesIfNoneMatch(
  header: string | undefined,
  etag: string,
): boolean {
  if (!header) {
    return false;
  }
  return header
    .split(',')
    .map((tag) => tag.trim().replace(/^W\//, ''))
    .some((tag) => tag === '*' || tag === etag);
}

@Controller('atlas')
export class AtlasController {
  constructor(private readonly getAtlas: GetAtlasUseCase) {}

  @Get()
  async get(
    @Query('locale') locale: unknown,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const edition = (await this.getAtlas.execute()).edition(
      parseLocale(locale),
    );
    const etag = `"${edition.version}"`;

    res.setHeader('Cache-Control', CACHE_CONTROL);
    res.setHeader('ETag', etag);
    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      res.status(304).end();
      return;
    }
    res.status(200).type('application/json').send(edition.json);
  }
}
