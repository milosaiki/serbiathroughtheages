import { Injectable } from '@nestjs/common';
import {
  battleCreateSchema,
  battleUpdateSchema,
  cityUpdateSchema,
  type CreateProposal,
  dynastyUpdateSchema,
  eraUpdateSchema,
  type FieldIssue,
  personCreateSchema,
  personUpdateSchema,
  placeCreateSchema,
  placeUpdateSchema,
  type Suggestion,
  type SuggestionDecision,
  type SyncEntityType,
} from '@srb/contracts';
import type { z } from 'zod';
import { ValidationError } from '../../../shared/errors/domain-errors.js';
import { toFieldIssues } from '../../../shared/http/schema-validation.js';
import { CreateContentUseCase } from '../../content/application/create-content.use-case.js';
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import { UpdateContentUseCase } from '../../content/application/update-content.use-case.js';
import type {
  CreateInput,
  Entity,
  UpdateInput,
} from '../../content/domain/content.types.js';
import {
  currentFieldValue,
  type FieldTarget,
  hasEvent,
  hasItem,
  sameValue,
  withEvent,
  withFieldValue,
  withItem,
} from '../domain/content-fields.js';
import { type EntityRef } from '../domain/sync-entity.js';
import { normalizeTitle } from '../domain/title-normalization.js';
import {
  payloadRequired,
  StaleSuggestionError,
  suggestionNotFound,
  suggestionNotPending,
} from '../domain/wiki-sync.errors.js';
import {
  EntityWriteLock,
  SuggestionRepository,
  WikiLinkRepository,
} from './ports/repositories.port.js';

type Of<K extends Suggestion['kind']> = Extract<Suggestion, { kind: K }>;

function prefixed(issues: readonly FieldIssue[], prefix: string): FieldIssue[] {
  return issues.map((issue) => ({
    ...issue,
    path: issue.path === '' ? prefix : `${prefix}.${issue.path}`,
  }));
}

/** Full-replace body for UpdateContentUseCase: the entity minus its id, validated like an admin PUT. */
function updateBody<T>(schema: z.ZodType<T>, entity: { id: string }): T {
  const { id: _id, ...body } = entity;
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ValidationError(
      'Validation failed',
      toFieldIssues(parsed.error.issues),
    );
  }
  return parsed.data;
}

/** The full-replace schema each suggestable resource is written back through. */
const UPDATE_SCHEMAS: { [R in SyncEntityType]: z.ZodType<UpdateInput<R>> } = {
  eras: eraUpdateSchema,
  people: personUpdateSchema,
  battles: battleUpdateSchema,
  dynasties: dynastyUpdateSchema,
  cities: cityUpdateSchema,
  places: placeUpdateSchema,
};

/**
 * POST /suggestions/:id/accept. Every content change goes through the content use cases, so it gets
 * the same validation, reference checks and notifier (atlas cache, web revalidation) as an admin edit.
 *
 * Order: claim first (pending → accepted, atomically), then write, so of two concurrent accepts
 * only one writes. If the write fails the claim is undone: a stale suggestion becomes superseded,
 * any other failure (validation, a missing record, a crash) puts it back to pending. The
 * read-modify-write of an existing record runs under that record's EntityWriteLock, so accepts of
 * two suggestions for the same record (a bio and a title) can't overwrite each other.
 */
@Injectable()
export class AcceptSuggestionUseCase {
  constructor(
    private readonly suggestions: SuggestionRepository,
    private readonly links: WikiLinkRepository,
    private readonly locks: EntityWriteLock,
    private readonly getContent: GetContentUseCase,
    private readonly updateContent: UpdateContentUseCase,
    private readonly createContent: CreateContentUseCase,
  ) {}

  async execute(
    id: string,
    payload: Record<string, unknown> | undefined,
    admin: string,
  ): Promise<SuggestionDecision> {
    const suggestion = await this.suggestions.findById(id);
    if (!suggestion) {
      throw suggestionNotFound(id);
    }
    if (suggestion.status !== 'pending') {
      throw suggestionNotPending(suggestion.status);
    }

    const claimed = await this.suggestions.claim(id, admin);
    if (!claimed) {
      const latest = await this.suggestions.findById(id);
      throw suggestionNotPending(latest?.status ?? 'superseded');
    }
    let entityId: string;
    try {
      entityId = await this.apply(suggestion, payload);
    } catch (error) {
      // The original error is what the admin needs; a failed undo can't replace it.
      await this.suggestions
        .unclaim(
          id,
          error instanceof StaleSuggestionError ? 'superseded' : 'pending',
        )
        .catch(() => undefined);
      throw error;
    }
    return { suggestion: claimed, entityId };
  }

  private apply(
    suggestion: Suggestion,
    payload: Record<string, unknown> | undefined,
  ): Promise<string> {
    switch (suggestion.kind) {
      case 'link':
        return this.locked(suggestion, () => this.acceptLink(suggestion));
      case 'field':
        return this.locked(suggestion, () => this.acceptField(suggestion));
      case 'event':
        return this.locks.withLock(
          { entityType: 'eras', entityId: suggestion.proposal.eraId },
          () => this.acceptEvent(suggestion),
        );
      case 'item':
        return this.locked(suggestion, () => this.acceptItem(suggestion));
      case 'create':
        return this.acceptCreate(suggestion, payload);
    }
  }

  /** Under the lock of the suggestion's own record. */
  private locked(
    suggestion: Of<'link' | 'field' | 'item'>,
    fn: () => Promise<string>,
  ): Promise<string> {
    return this.locks.withLock(
      { entityType: suggestion.entityType, entityId: suggestion.entityId },
      fn,
    );
  }

  /** Thrown from inside apply; execute turns the claim into `superseded`. */
  private stale(): Promise<never> {
    return Promise.reject(new StaleSuggestionError());
  }

  private async acceptLink(suggestion: Of<'link'>): Promise<string> {
    const ref: EntityRef = {
      entityType: suggestion.entityType,
      entityId: suggestion.entityId,
    };
    await this.getContent.execute(ref.entityType, ref.entityId);
    const existing = await this.links.find(ref);
    if (
      existing &&
      normalizeTitle(existing.wikipediaTitle) !==
        normalizeTitle(suggestion.proposal.wikipediaTitle)
    ) {
      return this.stale();
    }
    await this.links.save({
      ...ref,
      wikipediaTitle: suggestion.proposal.wikipediaTitle,
      wikidataId: suggestion.proposal.wikidataId,
      method: 'accepted',
      lastSyncedAt: null,
    });
    await this.suggestions.supersedePendingLinks(ref, suggestion.id);
    return ref.entityId;
  }

  private async fieldTarget(suggestion: Of<'field'>): Promise<FieldTarget> {
    const { entityType, entityId } = suggestion;
    switch (entityType) {
      case 'people':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
      case 'battles':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
      case 'places':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
      case 'cities':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
      case 'eras':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
      case 'dynasties':
        return {
          entityType,
          entity: await this.getContent.execute(entityType, entityId),
        };
    }
  }

  /** Writes the whole entity back through the content update use case (validation, references, notifier). */
  private async update<R extends SyncEntityType>(
    resource: R,
    entity: Entity<R>,
  ): Promise<void> {
    await this.updateContent.execute(
      resource,
      entity.id,
      updateBody(UPDATE_SCHEMAS[resource], entity),
    );
  }

  private write(target: FieldTarget): Promise<void> {
    switch (target.entityType) {
      case 'people':
        return this.update(target.entityType, target.entity);
      case 'battles':
        return this.update(target.entityType, target.entity);
      case 'places':
        return this.update(target.entityType, target.entity);
      case 'cities':
        return this.update(target.entityType, target.entity);
      case 'eras':
        return this.update(target.entityType, target.entity);
      case 'dynasties':
        return this.update(target.entityType, target.entity);
    }
  }

  private async acceptField(suggestion: Of<'field'>): Promise<string> {
    const { field, current, proposed } = suggestion.proposal;
    const target = await this.fieldTarget(suggestion);
    if (!sameValue(currentFieldValue(target, field), current)) {
      return this.stale();
    }
    const next = withFieldValue(target, field, proposed);
    if (!next) {
      throw new ValidationError('Validation failed', [
        {
          path: 'proposal.proposed',
          message: `Not a valid value for ${field}`,
        },
      ]);
    }
    await this.write(next);
    return suggestion.entityId;
  }

  private async acceptEvent(suggestion: Of<'event'>): Promise<string> {
    const { eraId, event } = suggestion.proposal;
    const era = await this.getContent.execute('eras', eraId);
    if (hasEvent(era, event)) {
      return this.stale();
    }
    await this.update('eras', withEvent(era, event));
    return eraId;
  }

  /** Appends a fact or relation. No stale check: an item already present is accepted without a write. */
  private async acceptItem(suggestion: Of<'item'>): Promise<string> {
    const person = await this.getContent.execute('people', suggestion.entityId);
    if (!hasItem(person, suggestion.proposal)) {
      await this.update('people', withItem(person, suggestion.proposal));
    }
    return person.id;
  }

  private async acceptCreate(
    suggestion: Of<'create'>,
    payload: Record<string, unknown> | undefined,
  ): Promise<string> {
    if (payload === undefined) {
      throw payloadRequired();
    }
    const { resource, wikipediaTitle } = suggestion.proposal;
    const id = await this.createEntity(resource, payload);
    if (wikipediaTitle !== null) {
      await this.links.save({
        entityType: resource,
        entityId: id,
        wikipediaTitle,
        wikidataId: null,
        method: 'accepted',
        lastSyncedAt: null,
      });
    }
    return id;
  }

  private createEntity(
    resource: CreateProposal['resource'],
    payload: Record<string, unknown>,
  ): Promise<string> {
    switch (resource) {
      case 'people':
        return this.create('people', personCreateSchema, payload);
      case 'battles':
        return this.create('battles', battleCreateSchema, payload);
      case 'places':
        return this.create('places', placeCreateSchema, payload);
    }
  }

  /** Schema and reference failures come back as 400 issues under `payload.`. */
  private async create<R extends CreateProposal['resource']>(
    resource: R,
    schema: z.ZodType<CreateInput<R>>,
    payload: Record<string, unknown>,
  ): Promise<string> {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ValidationError(
        'Validation failed',
        prefixed(toFieldIssues(parsed.error.issues), 'payload'),
      );
    }
    try {
      return (await this.createContent.execute(resource, parsed.data)).id;
    } catch (error) {
      if (error instanceof ValidationError) {
        throw new ValidationError(
          error.message,
          prefixed(error.issues, 'payload'),
        );
      }
      throw error;
    }
  }
}
