import {
  ConflictError,
  NotFoundError,
} from '../../../shared/errors/domain-errors.js';
import type { Resource } from './content.types.js';
import { definitionOf } from './resource-definitions.js';

function capitalized(resource: Resource): string {
  const noun = definitionOf(resource).singular;
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

export function contentNotFound(resource: Resource, id: string): NotFoundError {
  return new NotFoundError(`${capitalized(resource)} "${id}" not found`);
}

export function contentAlreadyExists(
  resource: Resource,
  id: string,
): ConflictError {
  return new ConflictError(
    `${capitalized(resource)} "${id}" already exists`,
    undefined,
    'id_taken',
  );
}

export function contentStillReferenced(
  resource: Resource,
  id: string,
  references: readonly string[],
): ConflictError {
  return new ConflictError(
    `${capitalized(resource)} "${id}" is still referenced`,
    references,
  );
}
