// Route parameter schemas (validated by the global StandardSchemaValidationPipe).
import {
  slugSchema,
  SYNC_ENTITY_TYPES,
  type SyncEntityType,
} from '@srb/contracts';
import { z } from 'zod';

export type UuidParams = { id: string };
export type EntityParams = { entityType: SyncEntityType; entityId: string };
export type EntityItemParams = EntityParams & UuidParams;

export const uuidParams: z.ZodType<UuidParams> = z.strictObject({
  id: z.uuid('Must be a UUID'),
});

export const entityParams: z.ZodType<EntityParams> = z.strictObject({
  entityType: z.enum(SYNC_ENTITY_TYPES),
  entityId: slugSchema,
});

/** One of a record's sources: /:entityType/:entityId/:id. */
export const entityItemParams: z.ZodType<EntityItemParams> = z.strictObject({
  entityType: z.enum(SYNC_ENTITY_TYPES),
  entityId: slugSchema,
  id: z.uuid('Must be a UUID'),
});
