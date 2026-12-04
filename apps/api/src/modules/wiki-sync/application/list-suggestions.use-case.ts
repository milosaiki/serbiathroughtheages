import { Injectable } from '@nestjs/common';
import type { SuggestionListQuery, SuggestionPage } from '@srb/contracts';
import { z } from 'zod';
import type { SuggestionCursor } from '../domain/suggestion.js';
import { invalidCursor } from '../domain/wiki-sync.errors.js';
import { SuggestionRepository } from './ports/repositories.port.js';

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

/** Opaque keyset cursor: base64url of [createdAt, id] of the last item on the page. */
export function encodeCursor(cursor: SuggestionCursor): string {
  return Buffer.from(
    JSON.stringify([cursor.createdAt, cursor.id]),
    'utf8',
  ).toString('base64url');
}

export function decodeCursor(raw: string): SuggestionCursor {
  try {
    const parsed = cursorSchema.safeParse(
      JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')),
    );
    if (parsed.success) {
      return { createdAt: parsed.data[0], id: parsed.data[1] };
    }
  } catch {
    // fall through
  }
  throw invalidCursor();
}

/** GET /suggestions: keyset on (created_at desc, id desc), plus the total pending count (unfiltered). */
@Injectable()
export class ListSuggestionsUseCase {
  constructor(private readonly suggestions: SuggestionRepository) {}

  async execute(query: SuggestionListQuery): Promise<SuggestionPage> {
    const after =
      query.cursor === undefined ? null : decodeCursor(query.cursor);
    const filter = {
      status: query.status,
      kind: query.kind,
      entityType: query.entityType,
      entityId: query.entityId,
      runId: query.runId,
    };
    const [rows, pendingTotal] = await Promise.all([
      this.suggestions.list(filter, after, query.limit + 1),
      this.suggestions.countPending(),
    ]);
    const items = rows.slice(0, query.limit);
    const last = items.at(-1);
    const nextCursor =
      rows.length > query.limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null;
    return { items, nextCursor, pendingTotal };
  }
}
