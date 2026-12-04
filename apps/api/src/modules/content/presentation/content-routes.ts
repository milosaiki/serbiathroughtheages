import {
  battleCreateSchema,
  battleUpdateSchema,
  cityCreateSchema,
  cityUpdateSchema,
  dynastyCreateSchema,
  dynastyUpdateSchema,
  eraCreateSchema,
  eraUpdateSchema,
  personCreateSchema,
  personUpdateSchema,
  placeCreateSchema,
  placeUpdateSchema,
  reignCreateSchema,
  reignUpdateSchema,
  slugSchema,
} from '@srb/contracts';
import { z } from 'zod';
import type {
  CreateInput,
  Resource,
  UpdateInput,
} from '../domain/content.types.js';

export type IdParams = { id: string };

/** Request schemas for one resource's admin routes (bodies come straight from @srb/contracts). */
export type ContentRoute<R extends Resource> = {
  readonly resource: R;
  readonly create: z.ZodType<CreateInput<R>>;
  readonly update: z.ZodType<UpdateInput<R>>;
  readonly params: z.ZodType<IdParams>;
};

const slugParams = z.strictObject({ id: slugSchema });
const uuidParams = z.strictObject({ id: z.uuid('Must be a UUID') });

function route<R extends Resource>(
  resource: R,
  create: z.ZodType<CreateInput<R>>,
  update: z.ZodType<UpdateInput<R>>,
  params: z.ZodType<IdParams> = slugParams,
): ContentRoute<R> {
  return { resource, create, update, params };
}

export const CONTENT_ROUTES = [
  route('eras', eraCreateSchema, eraUpdateSchema),
  route('people', personCreateSchema, personUpdateSchema),
  route('battles', battleCreateSchema, battleUpdateSchema),
  route('reigns', reignCreateSchema, reignUpdateSchema, uuidParams),
  route('dynasties', dynastyCreateSchema, dynastyUpdateSchema),
  route('cities', cityCreateSchema, cityUpdateSchema),
  route('places', placeCreateSchema, placeUpdateSchema),
] as const;
