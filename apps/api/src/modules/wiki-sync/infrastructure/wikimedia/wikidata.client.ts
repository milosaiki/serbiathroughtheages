import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  WIKIMEDIA_BATCH,
  WikidataClient,
} from '../../application/ports/wikimedia.ports.js';
import { normalizeFileName } from '../../domain/media-rules.js';
import { isWikidataId } from '../../domain/sync-entity.js';
import type { ImageCandidate, WikidataFacts } from '../../domain/wiki-page.js';
import { PoliteHttpClient } from '../http/polite-http.client.js';
import { parseApiResponse } from './api-response.js';

const API = 'https://www.wikidata.org/w/api.php';
const EARTH = 'http://www.wikidata.org/entity/Q2';
const CIRCA = 'Q5727902';
const YEAR_PRECISION = 9;

const snakSchema = z.object({
  snaktype: z.string(),
  datavalue: z.object({ value: z.unknown() }).optional(),
});

const statementSchema = z.object({
  mainsnak: snakSchema,
  rank: z.enum(['preferred', 'normal', 'deprecated']).catch('normal'),
  qualifiers: z.record(z.string(), z.array(snakSchema)).optional(),
});

type Statement = z.infer<typeof statementSchema>;

const termSchema = z.object({ value: z.string() });

const entitySchema = z.object({
  id: z.string().optional(),
  missing: z.unknown().optional(),
  labels: z.record(z.string(), termSchema).optional(),
  aliases: z.record(z.string(), z.array(termSchema)).optional(),
  claims: z.record(z.string(), z.array(statementSchema)).optional(),
});

const responseSchema = z.object({
  entities: z.record(z.string(), entitySchema),
});

const entityIdValue = z.object({ id: z.string() });
const timeValue = z.object({ time: z.string(), precision: z.number() });
const coordinateValue = z.object({
  latitude: z.number(),
  longitude: z.number(),
  globe: z.string().optional(),
});

/** Non-deprecated statements; only the preferred ones when any are marked preferred. */
function best(statements: readonly Statement[] | undefined): Statement[] {
  const live = (statements ?? []).filter(
    (s) => s.rank !== 'deprecated' && s.mainsnak.snaktype === 'value',
  );
  const preferred = live.filter((s) => s.rank === 'preferred');
  return preferred.length > 0 ? preferred : live;
}

function isCirca(statement: Statement): boolean {
  return (statement.qualifiers?.P1480 ?? []).some(
    (q) => entityIdValue.safeParse(q.datavalue?.value).data?.id === CIRCA,
  );
}

function entityIds(statements: readonly Statement[] | undefined): string[] {
  return (statements ?? [])
    .filter((s) => s.rank !== 'deprecated')
    .flatMap((s) => {
      const id = entityIdValue.safeParse(s.mainsnak.datavalue?.value).data?.id;
      return id ? [id] : [];
    });
}

/** The year of a time value with year precision or finer; null otherwise. */
function timeYear(raw: unknown): number | null {
  const value = timeValue.safeParse(raw).data;
  if (!value || value.precision < YEAR_PRECISION) {
    return null;
  }
  const match = /^([+-])(\d+)-/.exec(value.time);
  return match ? Number(match[2]) * (match[1] === '-' ? -1 : 1) : null;
}

/** Year of a time statement with year precision or finer, not circa; null when absent or disputed. */
function year(statements: readonly Statement[] | undefined): number | null {
  const years = new Set(
    best(statements).flatMap((s) => {
      const value = isCirca(s) ? null : timeYear(s.mainsnak.datavalue?.value);
      return value === null ? [] : [value];
    }),
  );
  return years.size === 1 ? [...years][0] : null;
}

/** A qualifier's year (P580 / P582), when it has exactly one dated value. */
function qualifierYear(statement: Statement, property: string): number | null {
  const years = new Set(
    (statement.qualifiers?.[property] ?? []).flatMap((q) => {
      const value =
        q.snaktype === 'value' ? timeYear(q.datavalue?.value) : null;
      return value === null ? [] : [value];
    }),
  );
  return years.size === 1 ? [...years][0] : null;
}

/** Every non-deprecated file value of a multi-valued image statement (P94, P41), in statement order. */
function imageCandidates(
  statements: readonly Statement[] | undefined,
): ImageCandidate[] {
  const seen = new Set<string>();
  return (statements ?? []).flatMap((statement) => {
    const value = statement.mainsnak.datavalue?.value;
    if (
      statement.rank === 'deprecated' ||
      statement.mainsnak.snaktype !== 'value' ||
      typeof value !== 'string' ||
      value.trim() === ''
    ) {
      return [];
    }
    const file = normalizeFileName(value);
    // The same file listed twice (e.g. once per period) is one candidate: the first statement wins.
    if (seen.has(file)) {
      return [];
    }
    seen.add(file);
    return [
      {
        file,
        startYear: qualifierYear(statement, 'P580'),
        endYear: qualifierYear(statement, 'P582'),
        preferred: statement.rank === 'preferred',
      },
    ];
  });
}

function coordinates(
  statements: readonly Statement[] | undefined,
): WikidataFacts['coordinates'] {
  for (const statement of best(statements)) {
    const value = coordinateValue.safeParse(
      statement.mainsnak.datavalue?.value,
    ).data;
    if (value && (value.globe === undefined || value.globe === EARTH)) {
      return { lon: value.longitude, lat: value.latitude };
    }
  }
  return null;
}

function firstString(
  statements: readonly Statement[] | undefined,
): string | null {
  for (const statement of best(statements)) {
    const value = statement.mainsnak.datavalue?.value;
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }
  return null;
}

function isCyrillic(text: string): boolean {
  return /\p{Script=Cyrillic}/u.test(text) && !/\p{Script=Latin}/u.test(text);
}

/** Serbian Cyrillic label (sr-ec, else sr when Cyrillic) first, then the Cyrillic aliases. */
function cyrillicNames(entity: z.infer<typeof entitySchema>): string[] {
  const names = [
    entity.labels?.['sr-ec']?.value,
    entity.labels?.sr?.value,
    ...(entity.aliases?.['sr-ec'] ?? []).map((a) => a.value),
    ...(entity.aliases?.sr ?? []).map((a) => a.value),
  ].filter((n): n is string => n !== undefined && isCyrillic(n));
  return [...new Set(names.map((n) => n.trim()))];
}

export function toFacts(
  id: string,
  entity: z.infer<typeof entitySchema>,
): WikidataFacts {
  const claims = entity.claims ?? {};
  const image = firstString(claims.P18);
  return {
    id,
    instanceOf: entityIds(claims.P31),
    coordinates: coordinates(claims.P625),
    pointInTime: year(claims.P585),
    startYear: year(claims.P580),
    endYear: year(claims.P582),
    birthYear: year(claims.P569),
    deathYear: year(claims.P570),
    image: image === null ? null : normalizeFileName(image),
    coatsOfArms: imageCandidates(claims.P94),
    flags: imageCandidates(claims.P41),
    cyrillicNames: cyrillicNames(entity),
  };
}

/** ADAPTER: Wikidata `wbgetentities`, claims + Serbian/English terms only. */
@Injectable()
export class WikidataApiClient extends WikidataClient {
  constructor(private readonly http: PoliteHttpClient) {
    super();
  }

  async getFacts(ids: readonly string[]): Promise<Map<string, WikidataFacts>> {
    const valid = [...new Set(ids.filter(isWikidataId))];
    if (valid.length > WIKIMEDIA_BATCH) {
      throw new Error(`getFacts takes at most ${WIKIMEDIA_BATCH} ids`);
    }
    if (valid.length === 0) {
      return new Map();
    }
    const body = await this.http.actionApi(API, {
      action: 'wbgetentities',
      ids: valid.join('|'),
      props: 'claims|labels|aliases',
      languages: 'sr|sr-ec|en',
    });
    const { entities } = parseApiResponse(
      body,
      responseSchema,
      'Wikidata entities',
    );
    const facts = new Map<string, WikidataFacts>();
    for (const id of valid) {
      const entity = entities[id];
      if (entity && entity.missing === undefined) {
        facts.set(id, toFacts(id, entity));
      }
    }
    return facts;
  }
}
