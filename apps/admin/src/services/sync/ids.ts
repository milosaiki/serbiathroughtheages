// Guards for ids that arrive as bound Server Action arguments (they come from the client).

import { slugSchema } from "@srb/contracts";

const OPAQUE_ID = /^[A-Za-z0-9_-]{1,100}$/;

/** Server-generated ids (suggestions, media, sources): letters, digits, `-` and `_` only. */
export function isOpaqueId(value: unknown): value is string {
  return typeof value === "string" && OPAQUE_ID.test(value);
}

/** Record ids are slugs (the shared `slugSchema`). */
export function isEntityId(value: unknown): value is string {
  return slugSchema.safeParse(value).success;
}
