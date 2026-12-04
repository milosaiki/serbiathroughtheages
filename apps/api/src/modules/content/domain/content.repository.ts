import type { Entity, ReferenceTarget, Resource } from './content.types.js';

/** PORT: persistence for the seven content resources. Lists come back in the canonical atlas order. */
export abstract class ContentRepository {
  abstract list<R extends Resource>(resource: R): Promise<Entity<R>[]>;
  abstract findById<R extends Resource>(
    resource: R,
    id: string,
  ): Promise<Entity<R> | null>;
  /** The subset of `ids` that exist in `resource`. */
  abstract existingIds(
    resource: ReferenceTarget,
    ids: readonly string[],
  ): Promise<Set<string>>;
  abstract create<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>>;
  /** Full replace of an existing entity, matched by `entity.id`. */
  abstract update<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>>;
  abstract delete(resource: Resource, id: string): Promise<void>;
}
