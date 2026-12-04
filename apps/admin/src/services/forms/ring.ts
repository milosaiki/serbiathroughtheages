import { eraUpdateSchema, type LonLat } from "@srb/contracts";

export type RingStatus = { kind: "empty" } | { kind: "invalid"; message: string } | { kind: "ok"; points: number };

const ringSchema = eraUpdateSchema.shape.border;

/** Live status for the border/kosovo JSON textarea, validated with the shared ring schema. */
export function describeRing(text: string): RingStatus {
  const trimmed = text.trim();

  if (trimmed.length === 0) {
    return { kind: "empty" };
  }

  let value: unknown;

  try {
    value = JSON.parse(trimmed);
  } catch {
    return { kind: "invalid", message: "Not valid JSON" };
  }

  const result = ringSchema.safeParse(value);

  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue && issue.path.length > 0 ? `point ${Number(issue.path[0]) + 1}: ` : "";

    return { kind: "invalid", message: `${where}${issue?.message ?? "Invalid ring"}` };
  }

  return { kind: "ok", points: result.data?.length ?? 0 };
}

/** One `[lon, lat]` pair per line, so long rings stay readable and diffable. */
export function formatRing(ring: LonLat[] | null): string {
  if (!ring || ring.length === 0) {
    return "";
  }

  return `[\n${ring.map(([lon, lat]) => `  [${lon}, ${lat}]`).join(",\n")}\n]`;
}
