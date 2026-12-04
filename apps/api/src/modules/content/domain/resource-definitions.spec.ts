import { RESOURCES } from '@srb/contracts';
import { sampleAtlas } from '../../../../test/support/fixtures.js';
import type { Entity, ReferenceTarget, Resource } from './content.types.js';
import { definitionOf, REFERENCED_BY } from './resource-definitions.js';

function targetsOf<R extends Resource>(
  resource: R,
  entities: readonly Entity<R>[],
): Set<ReferenceTarget> {
  const definition = definitionOf(resource);
  return new Set(
    entities.flatMap((entity) =>
      definition.references(entity).map((ref) => ref.target),
    ),
  );
}

describe('resource definitions', () => {
  it('REFERENCED_BY matches the edges produced by references()', () => {
    const atlas = sampleAtlas();
    const observed: Record<ReferenceTarget, Resource[]> = {
      eras: [],
      people: [],
      cities: [],
    };

    for (const resource of RESOURCES) {
      for (const target of targetsOf(resource, atlas[resource])) {
        observed[target].push(resource);
      }
    }

    expect(observed).toEqual({
      eras: [...REFERENCED_BY.eras],
      people: [...REFERENCED_BY.people],
      cities: [...REFERENCED_BY.cities],
    });
  });

  it('reigns get a server id and keep it on update', () => {
    const { id: _id, ...reign } = sampleAtlas().reigns[0];
    const definition = definitionOf('reigns');
    expect(definition.fromCreate(reign, () => 'generated').id).toBe(
      'generated',
    );
    expect(definition.fromUpdate('kept', reign).id).toBe('kept');
  });
});
