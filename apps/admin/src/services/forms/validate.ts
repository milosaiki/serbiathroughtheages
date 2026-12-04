import type { z } from "zod";
import {
  battleCreateSchema,
  battleUpdateSchema,
  cityCreateSchema,
  cityUpdateSchema,
  dynastyCreateSchema,
  dynastyUpdateSchema,
  eraCreateSchema,
  eraUpdateSchema,
  personCreateSchema,
  personUpdateSchema,
  placeCreateSchema,
  placeUpdateSchema,
  reignCreateSchema,
  reignUpdateSchema,
  type FieldIssue,
  type Resource,
} from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { CreateMap, FormMode, UpdateMap } from "@/types/resource";
import { type FormReader, type ParsedForm, formReader } from "@/services/forms/fields";
import { type Collapse, friendlyError, ringCollapse, toFieldErrors, zodToFieldIssues } from "@/services/forms/issues";
import { parseEraForm } from "@/services/forms/eras";
import { parsePersonForm } from "@/services/forms/people";
import { parseBattleForm } from "@/services/forms/battles";
import { parseReignForm } from "@/services/forms/reigns";
import { parseDynastyForm } from "@/services/forms/dynasties";
import { parseCityForm } from "@/services/forms/cities";
import { parsePlaceForm } from "@/services/forms/places";

type SchemaPair<R extends Resource> = { create: z.ZodType<CreateMap[R]>; update: z.ZodType<UpdateMap[R]> };

const SCHEMAS: { [R in Resource]: SchemaPair<R> } = {
  eras: { create: eraCreateSchema, update: eraUpdateSchema },
  people: { create: personCreateSchema, update: personUpdateSchema },
  battles: { create: battleCreateSchema, update: battleUpdateSchema },
  reigns: { create: reignCreateSchema, update: reignUpdateSchema },
  dynasties: { create: dynastyCreateSchema, update: dynastyUpdateSchema },
  cities: { create: cityCreateSchema, update: cityUpdateSchema },
  places: { create: placeCreateSchema, update: placeUpdateSchema },
};

const PARSERS: Record<Resource, (form: FormReader, mode: FormMode) => ParsedForm> = {
  eras: parseEraForm,
  people: parsePersonForm,
  battles: parseBattleForm,
  reigns: parseReignForm,
  dynasties: parseDynastyForm,
  cities: parseCityForm,
  places: parsePlaceForm,
};

const COLLAPSE: Record<Resource, Collapse> = {
  eras: { border: ringCollapse, kosovo: ringCollapse },
  people: {},
  battles: {},
  reigns: {},
  dynasties: {},
  cities: {},
  places: {},
};

export type Validated<T> = { ok: true; payload: T } | { ok: false; fieldErrors: FieldErrors };

export function parseForm(resource: Resource, mode: FormMode, formData: FormData): ParsedForm {
  return PARSERS[resource](formReader(formData), mode);
}

function check<T>(schema: z.ZodType<T>, parsed: ParsedForm, collapse: Collapse): Validated<T> {
  const result = schema.safeParse(parsed.data, { error: friendlyError });
  const issues = [...parsed.issues, ...(result.success ? [] : zodToFieldIssues(result.error.issues))];

  if (!result.success || issues.length > 0) {
    return { ok: false, fieldErrors: toFieldErrors(issues, collapse) };
  }

  return { ok: true, payload: result.data };
}

export function validateCreate<R extends Resource>(resource: R, formData: FormData): Validated<CreateMap[R]> {
  return check(SCHEMAS[resource].create, parseForm(resource, "create", formData), COLLAPSE[resource]);
}

export function validateUpdate<R extends Resource>(resource: R, formData: FormData): Validated<UpdateMap[R]> {
  return check(SCHEMAS[resource].update, parseForm(resource, "update", formData), COLLAPSE[resource]);
}

/** Maps api 400 `issues[]` onto the same field paths as client-side validation. */
export function apiFieldErrors(resource: Resource, issues: FieldIssue[]): FieldErrors {
  return toFieldErrors(issues, COLLAPSE[resource]);
}
