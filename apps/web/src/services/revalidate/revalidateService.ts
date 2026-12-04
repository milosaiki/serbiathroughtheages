import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ATLAS_CACHE_TAG } from "@srb/contracts";

// Pure webhook logic for POST /api/revalidate. The route handler injects the
// configured secret and the Next revalidation call, so this stays unit-testable.

export const KNOWN_TAGS = [ATLAS_CACHE_TAG] as const;
export type KnownTag = (typeof KNOWN_TAGS)[number];

export const revalidatePayloadSchema = z.strictObject({
  tags: z.array(z.enum(KNOWN_TAGS)).min(1).max(16),
});

export type RevalidateResult =
  | { status: 200; body: { revalidated: KnownTag[] } }
  | { status: 400 | 401 | 503; body: { error: string } };

export type RevalidateInput = {
  expectedSecret: string | undefined;
  providedSecret: string | null;
  rawBody: string;
  revalidate: (tag: KnownTag) => void;
};

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison; hashing first gives equal-length buffers, so length differences don't leak or throw. */
export function isValidSecret(expected: string, provided: string | null): boolean {
  if (provided === null || provided.length === 0) {
    return false;
  }

  return timingSafeEqual(digest(expected), digest(provided));
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Returns the de-duplicated known tags, or null when the body is not a valid RevalidatePayload. */
export function parseRevalidateBody(raw: string): KnownTag[] | null {
  const result = revalidatePayloadSchema.safeParse(parseJson(raw));

  if (!result.success) {
    return null;
  }

  return [...new Set(result.data.tags)];
}

export function handleRevalidate(input: RevalidateInput): RevalidateResult {
  if (!input.expectedSecret) {
    return { status: 503, body: { error: "Revalidation is not configured" } };
  }

  if (!isValidSecret(input.expectedSecret, input.providedSecret)) {
    return { status: 401, body: { error: "Invalid revalidation secret" } };
  }

  const tags = parseRevalidateBody(input.rawBody);

  if (!tags) {
    return { status: 400, body: { error: `Body must be {"tags": [...]} with known tags: ${KNOWN_TAGS.join(", ")}` } };
  }

  tags.forEach((tag) => input.revalidate(tag));
  return { status: 200, body: { revalidated: tags } };
}
