// The `llm_extractions.output` column holds two kinds of validated model output:
// - section extractions (extract-section): `{events, entities}`, stored without a discriminator
// - per-record profiles (extract-profile): `{type: "profile", profile: {fields, items, events}}`
// Reads check the kind, so a key collision or a bad row can never hand one kind to the other reader.
import { z } from 'zod';
import {
  type Extraction,
  isProfileTextField,
  type ProfileExtraction,
  type ProfileTextField,
} from '../../domain/extraction.js';

const evidence = { sourceUrl: z.string(), quote: z.string() };

const storedProfileSchema = z.object({
  type: z.literal('profile'),
  profile: z.object({
    fields: z.array(
      z.union([
        z.object({
          field: z.literal('reignRanges'),
          value: z.array(z.tuple([z.number(), z.number()])),
          ...evidence,
        }),
        z.object({
          field: z.custom<ProfileTextField>(
            (v) => typeof v === 'string' && isProfileTextField(v),
          ),
          value: z.string(),
          ...evidence,
        }),
      ]),
    ),
    items: z.array(
      z.discriminatedUnion('field', [
        z.object({ field: z.literal('facts'), fact: z.string(), ...evidence }),
        z.object({
          field: z.literal('relations'),
          relation: z.object({
            label: z.string(),
            values: z.array(z.string()),
          }),
          ...evidence,
        }),
      ]),
    ),
    events: z.array(
      z.object({ year: z.string(), text: z.string(), ...evidence }),
    ),
  }),
}) satisfies z.ZodType<{ type: 'profile'; profile: ProfileExtraction }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A section extraction, or null when the row holds another kind (any `type` other than "section"). */
export function sectionFromOutput(output: unknown): Extraction | null {
  if (
    !isRecord(output) ||
    (output.type !== undefined && output.type !== 'section')
  ) {
    return null;
  }
  if (!Array.isArray(output.events) || !Array.isArray(output.entities)) {
    return null;
  }
  // Stored only after zod validation, under a key that includes the prompt version.
  return output as unknown as Extraction;
}

/** A profile, or null when the row is not a well-formed `{type: "profile"}` entry. */
export function profileFromOutput(output: unknown): ProfileExtraction | null {
  const parsed = storedProfileSchema.safeParse(output);
  return parsed.success ? parsed.data.profile : null;
}

export function profileOutput(profile: ProfileExtraction): {
  type: 'profile';
  profile: ProfileExtraction;
} {
  return { type: 'profile', profile };
}
