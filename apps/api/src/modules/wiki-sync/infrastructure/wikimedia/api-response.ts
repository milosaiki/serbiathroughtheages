// Shared parsing helpers for MediaWiki Action API responses (formatversion=2, errorformat=plaintext).
import { z } from 'zod';
import { WikimediaRequestError } from '../http/polite-http.client.js';

const apiErrorsSchema = z.object({
  errors: z
    .array(z.object({ code: z.string(), text: z.string().optional() }))
    .optional(),
  error: z.object({ code: z.string(), info: z.string().optional() }).optional(),
});

/** Throws on API-level errors (HTTP 200 with an `errors` array), then parses the body with `schema`. */
export function parseApiResponse<T>(
  body: unknown,
  schema: z.ZodType<T>,
  what: string,
): T {
  const errors = apiErrorsSchema.safeParse(body);
  if (errors.success) {
    const first = errors.data.errors?.[0] ?? errors.data.error;
    if (first) {
      throw new WikimediaRequestError(`${what}: API error ${first.code}`, null);
    }
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new WikimediaRequestError(`${what}: unexpected response shape`, null);
  }
  return parsed.data;
}

/** Titles the API cannot take in a `|`-separated list, or that are not valid titles at all. */
export function isSendableTitle(title: string): boolean {
  return (
    title.trim().length > 0 &&
    title.length <= 255 &&
    !/[#<>[\]{}|]/.test(title) &&
    !title.includes(String.fromCharCode(0x1f)) // MediaWiki's alternative multi-value separator
  );
}

export const normalizedSchema = z
  .array(z.object({ from: z.string(), to: z.string() }))
  .optional();
export const redirectsSchema = z
  .array(
    z.object({
      from: z.string(),
      to: z.string(),
      tofragment: z.string().optional(),
    }),
  )
  .optional();

/** Follows `normalized` then `redirects` (up to 3 hops) from a requested title. */
export function followTitle(
  requested: string,
  normalized: { from: string; to: string }[] | undefined,
  redirects: { from: string; to: string; tofragment?: string }[] | undefined,
): { title: string; redirected: boolean; fragment: string | null } {
  let title = normalized?.find((n) => n.from === requested)?.to ?? requested;
  let redirected = false;
  let fragment: string | null = null;
  for (let hop = 0; hop < 3; hop += 1) {
    const redirect = redirects?.find((r) => r.from === title);
    if (!redirect) {
      break;
    }
    title = redirect.to;
    redirected = true;
    fragment = redirect.tofragment ?? null;
  }
  return { title, redirected, fragment };
}
