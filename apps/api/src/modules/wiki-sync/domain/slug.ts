// Slug ids for create drafts ("Battle of Rovine" → "battle-of-rovine"). The admin can change it.
import { normalizeTitle } from './title-normalization.js';

const MAX_SLUG = 64;

export function slugify(name: string): string {
  const base = normalizeTitle(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cut =
    base.length <= MAX_SLUG
      ? base
      : base.slice(0, MAX_SLUG).replace(/-[^-]*$/, '');
  if (cut === '' || cut === 'new') {
    return 'draft';
  }
  return cut;
}
