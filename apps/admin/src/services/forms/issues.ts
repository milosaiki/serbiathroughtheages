import type { z } from "zod";
import type { FieldIssue } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";

type ErrorMap = z.core.$ZodErrorMap;

/**
 * Per-parse zod error map: friendlier wording for type and range errors caused by form coercion.
 * Messages defined in the shared schemas ("Required", refinements) take precedence over this map.
 */
export const friendlyError: ErrorMap = (issue) => {
  if ((issue.code === "invalid_type" || issue.code === "invalid_value") && (issue.input === undefined || issue.input === null)) {
    return "Required";
  }

  if (issue.code === "invalid_type") {
    if (issue.expected === "int") {
      return "Enter a whole number";
    }

    if (issue.expected === "number") {
      return "Enter a number";
    }

    return undefined;
  }

  if (issue.code === "too_small" && issue.origin === "string" && Number(issue.minimum) === 1) {
    return "Required";
  }

  if (issue.code === "too_small" && issue.origin === "number") {
    return `Must be ${String(issue.minimum)} or more`;
  }

  if (issue.code === "too_big" && issue.origin === "number") {
    return `Must be ${String(issue.maximum)} or less`;
  }

  if (issue.code === "too_small" && issue.origin === "array") {
    return `Add at least ${String(issue.minimum)}`;
  }

  if (issue.code === "invalid_value") {
    return "Choose one of the options";
  }

  return undefined;
};

export function zodToFieldIssues(issues: readonly z.core.$ZodIssue[]): FieldIssue[] {
  return issues.map((issue) => ({ path: issue.path.map(String).join("."), message: issue.message }));
}

/** Fields rendered as one control (a JSON textarea) whose nested issue paths collapse onto the root. */
export type Collapse = Record<string, (rest: string[], message: string) => string>;

export const ringCollapse = (rest: string[], message: string): string => {
  if (rest.length === 0) {
    return message;
  }

  const point = Number(rest[0]) + 1;
  const axis = rest[1] === "0" ? " longitude" : rest[1] === "1" ? " latitude" : "";

  return `Point ${point}${axis}: ${message}`;
};

function collapsed(issue: FieldIssue, collapse: Collapse): FieldIssue {
  const [root = "", ...rest] = issue.path.split(".");
  const format = collapse[root];

  if (!format || rest.length === 0) {
    return issue;
  }

  return { path: root, message: format(rest, issue.message) };
}

/** First message per path wins, so put the most specific source first. */
export function toFieldErrors(issues: FieldIssue[], collapse: Collapse = {}): FieldErrors {
  const errors: FieldErrors = {};

  for (const issue of issues.map((item) => collapsed(item, collapse))) {
    if (!(issue.path in errors)) {
      errors[issue.path] = issue.message;
    }
  }

  return errors;
}

/** Error for `path` itself. */
export function errorAt(errors: FieldErrors, path: string): string | undefined {
  return errors[path];
}

function words(segment: string): string {
  return segment.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

const SERBIAN_PREFIX = "translations.sr.";

/** "events.2.text" → "Events, row 3, text"; "translations.sr.summary" → "Serbian summary". Used in the error summary. */
export function humanizePath(path: string): string {
  if (path.length === 0) {
    return "Form";
  }

  if (path.startsWith(SERBIAN_PREFIX)) {
    return `Serbian ${humanizePath(path.slice(SERBIAN_PREFIX.length)).toLowerCase()}`;
  }

  const parts = path.split(".").map((segment) => (/^\d+$/.test(segment) ? `row ${Number(segment) + 1}` : words(segment)));
  const [first = "", ...rest] = parts;

  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(", ");
}

/** DOM id for the control bound to a field path. */
export function fieldId(path: string): string {
  return `f-${path.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}
