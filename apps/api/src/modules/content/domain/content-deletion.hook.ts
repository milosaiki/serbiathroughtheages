import type { Resource } from './content.types.js';

/**
 * PORT: told after an entity is deleted, so data that hangs off it in other features (Wikipedia
 * links, images, pending suggestions) can go too. Implementations must not throw for missing data.
 */
export abstract class ContentDeletionHook {
  abstract contentDeleted(resource: Resource, id: string): Promise<void>;
}
