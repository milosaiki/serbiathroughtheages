import { Injectable } from '@nestjs/common';
import type { FieldIssue } from '@srb/contracts';
import { ValidationError } from '../../../shared/errors/domain-errors.js';
import { ContentRepository } from '../domain/content.repository.js';
import type {
  Entity,
  OutboundReference,
  ReferenceTarget,
  Resource,
} from '../domain/content.types.js';
import {
  definitionOf,
  isReferenceTarget,
  REFERENCED_BY,
  referencesTo,
} from '../domain/resource-definitions.js';

const TARGETS: readonly ReferenceTarget[] = ['eras', 'people', 'cities'];

/** Applies the domain's reference rules against the repository port. */
@Injectable()
export class ReferenceIntegrity {
  constructor(private readonly repository: ContentRepository) {}

  /** Throws a ValidationError (400) listing every reference that points at a missing entity. */
  async assertReferencesExist<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<void> {
    const references = definitionOf(resource).references(entity);
    if (references.length === 0) {
      return;
    }
    const issues = await this.findMissing(references);
    if (issues.length > 0) {
      throw new ValidationError('Unknown references', issues);
    }
  }

  /** Every `"<table>:<id>"` that still points at `resource`/`id`. Empty when the delete is safe. */
  async inboundReferences(resource: Resource, id: string): Promise<string[]> {
    if (!isReferenceTarget(resource)) {
      return [];
    }
    const found: string[] = [];
    for (const source of REFERENCED_BY[resource]) {
      found.push(...(await this.referencesFrom(source, resource, id)));
    }
    return found;
  }

  private async referencesFrom<S extends Resource>(
    source: S,
    target: ReferenceTarget,
    id: string,
  ): Promise<string[]> {
    const entities = await this.repository.list(source);
    return referencesTo(source, entities, target, id);
  }

  private async findMissing(
    references: readonly OutboundReference[],
  ): Promise<FieldIssue[]> {
    const existing = new Map<ReferenceTarget, Set<string>>();
    for (const target of TARGETS) {
      const ids = [
        ...new Set(
          references
            .filter((ref) => ref.target === target)
            .map((ref) => ref.id),
        ),
      ];
      if (ids.length > 0) {
        existing.set(target, await this.repository.existingIds(target, ids));
      }
    }
    return references
      .filter((ref) => !existing.get(ref.target)?.has(ref.id))
      .map((ref) => ({
        path: ref.path,
        message: `Unknown ${definitionOf(ref.target).singular} "${ref.id}"`,
      }));
  }
}
