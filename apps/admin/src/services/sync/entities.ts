import { SYNC_ENTITY_TYPES, type SyncEntityType } from "@srb/contracts";

/** Resources with a Wikipedia panel (everything but reigns). */
export function isSyncEntityType(value: unknown): value is SyncEntityType {
  return typeof value === "string" && (SYNC_ENTITY_TYPES as readonly string[]).includes(value);
}
