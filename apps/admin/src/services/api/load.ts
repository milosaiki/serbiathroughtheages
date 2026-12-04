import "server-only";
import { ApiRequestError } from "@/services/api/errors";

export type Loaded<T> = { ok: true; data: T } | { ok: false; error: ApiRequestError };

/**
 * Resolves api failures into a value so pages can render an inline error state.
 * Anything that is not an ApiRequestError (redirects, notFound, dynamic-rendering signals) is rethrown.
 */
export async function load<T>(promise: Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await promise };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      return { ok: false, error };
    }

    throw error;
  }
}
