import type { Resource } from './content.types.js';

export type ContentChange = {
  resource: Resource;
  id: string;
  action: 'created' | 'updated' | 'deleted';
};

/**
 * PORT: told after every successful write. Must not throw and must not block the write:
 * implementations do their side effects (cache invalidation, webhooks) fire-and-forget.
 */
export abstract class ContentChangedNotifier {
  abstract contentChanged(change: ContentChange): void;
}
