import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { FieldIssue } from '@srb/contracts';
import { ValidationError } from '../errors/domain-errors.js';

/** The subset of a Standard Schema issue we rely on (avoids a direct @standard-schema/spec dependency). */
type SchemaIssue = {
  readonly message: string;
  readonly path?:
    ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined;
};

function segmentToString(
  segment: PropertyKey | { readonly key: PropertyKey },
): string {
  if (typeof segment === 'object') {
    return String(segment.key);
  }
  return String(segment);
}

/** zod reports unknown keys as one issue on the parent object; the admin wants one per field. */
function unrecognizedKeys(issue: SchemaIssue): string[] | null {
  const candidate = issue as SchemaIssue & { code?: unknown; keys?: unknown };
  if (
    candidate.code !== 'unrecognized_keys' ||
    !Array.isArray(candidate.keys)
  ) {
    return null;
  }
  return candidate.keys.map(String);
}

function joinPath(segments: readonly string[]): string {
  return segments.join('.');
}

/** Flattens schema issues into the contract's `{ path: "events.2.text", message }` form. */
export function toFieldIssues(issues: readonly SchemaIssue[]): FieldIssue[] {
  return issues.flatMap((issue) => {
    const base = (issue.path ?? []).map(segmentToString);
    const keys = unrecognizedKeys(issue);
    if (keys) {
      return keys.map((key) => ({
        path: joinPath([...base, key]),
        message: 'Unknown field',
      }));
    }
    return [{ path: joinPath(base), message: issue.message }];
  });
}

/**
 * Global pipe. Validates `@Body({ schema })` and `@Param({ schema })` with the shared zod schemas,
 * and raises a ValidationError so the filter can emit `issues[]`.
 */
export function createSchemaValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new ValidationError('Validation failed', toFieldIssues(issues)),
  });
}
