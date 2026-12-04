import type { FieldErrors, FormState } from "@/types/form";

export function plural(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
}

/** Error state for a form: the given message, or "N fields need attention." */
export function invalid(fieldErrors: FieldErrors, message?: string): FormState {
  const count = Object.keys(fieldErrors).length;
  const summary = count === 1 ? "1 field needs attention." : `${count} fields need attention.`;

  return { status: "error", message: message ?? summary, fieldErrors };
}
