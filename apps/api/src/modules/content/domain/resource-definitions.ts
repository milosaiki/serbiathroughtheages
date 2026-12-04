// Domain rules per resource: how an entity is built from a write, and which ids it references.
// The outbound references are the single source of truth for both rules in the contract:
// referential checks on create/update, and delete guards (who points at me?).
import type {
  CreateInput,
  Entity,
  OutboundReference,
  ReferenceTarget,
  Resource,
  UpdateInput,
} from './content.types.js';

export type ResourceDefinition<R extends Resource> = {
  /** Singular noun used in messages, e.g. `Unknown person "foo"`. */
  readonly singular: string;
  /** Reigns get a server-generated UUID; every other resource uses the client's slug. */
  readonly serverGeneratedId: boolean;
  fromCreate(input: CreateInput<R>, newId: () => string): Entity<R>;
  fromUpdate(id: string, input: UpdateInput<R>): Entity<R>;
  references(entity: Entity<R>): OutboundReference[];
};

function each(
  path: string,
  target: ReferenceTarget,
  ids: readonly string[],
): OutboundReference[] {
  return ids.map((id, index) => ({ path: `${path}.${index}`, target, id }));
}

export const RESOURCE_DEFINITIONS: { [R in Resource]: ResourceDefinition<R> } =
  {
    eras: {
      singular: 'era',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: (era) =>
        era.capital === null
          ? []
          : [{ path: 'capital', target: 'cities', id: era.capital }],
    },
    people: {
      singular: 'person',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      // relations[].values mix person ids and free text, so they are deliberately not checked.
      references: () => [],
    },
    battles: {
      singular: 'battle',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: (battle) => [
        { path: 'eraId', target: 'eras', id: battle.eraId },
        ...each('participants', 'people', battle.participants),
      ],
    },
    reigns: {
      singular: 'reign',
      serverGeneratedId: true,
      fromCreate: (input, newId) => ({ ...input, id: newId() }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: (reign) => [
        { path: 'eraId', target: 'eras', id: reign.eraId },
        ...(reign.rulerId === null
          ? []
          : [
              { path: 'rulerId', target: 'people' as const, id: reign.rulerId },
            ]),
        ...each('figures', 'people', reign.figures),
      ],
    },
    dynasties: {
      singular: 'dynasty',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: (dynasty) =>
        dynasty.generations.flatMap((generation, g) =>
          generation.flatMap((row, r) =>
            each(`generations.${g}.${r}.people`, 'people', row.people),
          ),
        ),
    },
    cities: {
      singular: 'city',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: () => [],
    },
    places: {
      singular: 'place',
      serverGeneratedId: false,
      fromCreate: (input) => ({ ...input }),
      fromUpdate: (id, input) => ({ ...input, id }),
      references: () => [],
    },
  };

export function definitionOf<R extends Resource>(
  resource: R,
): ResourceDefinition<R> {
  return RESOURCE_DEFINITIONS[resource];
}

/**
 * Which resources can hold references to each target. Must agree with `references()` above;
 * resource-definitions.spec.ts asserts that it does.
 */
export const REFERENCED_BY: { [T in ReferenceTarget]: readonly Resource[] } = {
  eras: ['battles', 'reigns'],
  people: ['battles', 'reigns', 'dynasties'],
  cities: ['eras'],
};

export function isReferenceTarget(
  resource: Resource,
): resource is ReferenceTarget {
  return resource in REFERENCED_BY;
}

/** Returns `"<source>:<id>"` for every entity of `source` that references `target`/`targetId`. */
export function referencesTo<S extends Resource>(
  source: S,
  entities: readonly Entity<S>[],
  target: ReferenceTarget,
  targetId: string,
): string[] {
  const definition = definitionOf(source);
  return entities
    .filter((entity) =>
      definition
        .references(entity)
        .some((ref) => ref.target === target && ref.id === targetId),
    )
    .map((entity) => `${source}:${entity.id}`);
}
