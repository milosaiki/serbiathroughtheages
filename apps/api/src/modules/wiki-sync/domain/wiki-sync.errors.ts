import {
  MAX_ENTITY_SOURCES,
  type SuggestionStatus,
  type SyncEntityType,
} from '@srb/contracts';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../../shared/errors/domain-errors.js';

/** 409: one run at a time, across instances. */
export class SyncAlreadyRunningError extends ConflictError {
  constructor() {
    super('A sync run is already in progress', undefined, 'sync_running');
  }
}

/** 409: the URL is already a source (globally, or for this record). */
export class SourceExistsError extends ConflictError {
  constructor() {
    super('That URL is already a source', undefined, 'source_exists');
  }
}

/** 400: the record already has MAX_ENTITY_SOURCES extra sources. */
export class SourceLimitError extends ValidationError {
  constructor() {
    super(
      `A record can have at most ${MAX_ENTITY_SOURCES} sources`,
      [
        {
          path: 'url',
          message: `At most ${MAX_ENTITY_SOURCES} sources per record; remove one first`,
        },
      ],
      'source_limit',
    );
  }
}

/** 409 "stale": the curated value changed since the suggestion was made; it is now superseded. */
export class StaleSuggestionError extends ConflictError {
  constructor() {
    super(
      'Suggestion is stale: the current value changed since it was proposed, so it was marked superseded',
      undefined,
      'suggestion_stale',
    );
  }
}

export function syncNotConfigured(): ServiceUnavailableError {
  return new ServiceUnavailableError(
    'Wikipedia sync is not configured (WIKI_USER_AGENT is unset)',
  );
}

export function runNotFound(id: string): NotFoundError {
  return new NotFoundError(`Sync run "${id}" not found`);
}

export function suggestionNotFound(id: string): NotFoundError {
  return new NotFoundError(`Suggestion "${id}" not found`);
}

export function suggestionNotPending(status: SuggestionStatus): ConflictError {
  return new ConflictError(
    `Suggestion is already ${status}`,
    undefined,
    'suggestion_not_pending',
  );
}

export function wikiLinkNotFound(
  entityType: SyncEntityType,
  entityId: string,
): NotFoundError {
  return new NotFoundError(`No Wikipedia link for ${entityType}/${entityId}`);
}

export function mediaNotFound(id: string): NotFoundError {
  return new NotFoundError(`Image "${id}" not found`);
}

export function wikipediaPageMissing(): ValidationError {
  return new ValidationError('Wikipedia page not found', [
    {
      path: 'wikipediaTitle',
      message: 'No English Wikipedia article has this title',
    },
  ]);
}

export function invalidCursor(): ValidationError {
  return new ValidationError('Validation failed', [
    { path: 'cursor', message: 'Invalid cursor' },
  ]);
}

export function payloadRequired(): ValidationError {
  return new ValidationError('Validation failed', [
    {
      path: 'payload',
      message: 'Required: the completed draft for a create suggestion',
    },
  ]);
}

export function syncSourceNotFound(id: string): NotFoundError {
  return new NotFoundError(`Sync source "${id}" not found`);
}

export function entitySourceNotFound(id: string): NotFoundError {
  return new NotFoundError(`Source "${id}" not found`);
}
