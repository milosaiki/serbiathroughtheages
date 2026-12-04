import type { Resource } from "@srb/contracts";

/** Dotted field path (e.g. `events.2.text`) → first message for that path. */
export type FieldErrors = Record<string, string>;

export type FormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors: FieldErrors }
  | { status: "success"; message: string; at: number };

export type ReferenceLink = { resource: Resource | null; id: string; label: string; href: string | null };

export type DeleteState =
  | { status: "idle" }
  | { status: "error"; message: string; references: ReferenceLink[] };

export type LoginState = { status: "idle" } | { status: "error"; message: string; fieldErrors: FieldErrors; email: string };

export const IDLE: { status: "idle" } = { status: "idle" };
