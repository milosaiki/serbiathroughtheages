"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Resource } from "@srb/contracts";
import type { DeleteState, FormState } from "@/types/form";
import { ApiRequestError, describeApiError } from "@/services/api/errors";
import { invalid, plural } from "@/services/forms/state";
import { apiFieldErrors, validateCreate, validateUpdate } from "@/services/forms/validate";
import { createResource, deleteResource, updateResource } from "@/services/resources/api";
import { RESOURCE_META, editHref, isResource, listHref } from "@/services/resources/meta";
import { describeReferences, parseReference, toReferenceLinks, type LabelLookup } from "@/services/resources/references";
import { loadLabelLookup } from "@/services/resources/views";
import { load } from "@/services/api/load";

type Outcome = { state: FormState } | { redirectTo: string };

/** Maps an api failure onto form state. Non-api errors (redirects included) are rethrown. */
function apiFailure(resource: Resource, error: unknown, creating: boolean): FormState {
  if (!(error instanceof ApiRequestError)) {
    throw error;
  }

  const singular = RESOURCE_META[resource].singular;

  if (error.status === 400 && error.issues.length > 0) {
    return invalid(apiFieldErrors(resource, error.issues), `The api rejected ${plural(error.issues.length, "field")}.`);
  }

  if (creating && error.code === "id_taken") {
    return invalid({ id: "This id is already taken. Choose another." }, `A ${singular} with this id already exists.`);
  }

  if (error.status === 404) {
    return invalid({}, `This ${singular} no longer exists. It may have been deleted.`);
  }

  return invalid({}, describeApiError(error));
}

async function createOutcome<R extends Resource>(resource: R, formData: FormData): Promise<Outcome> {
  const validated = validateCreate(resource, formData);

  if (!validated.ok) {
    return { state: invalid(validated.fieldErrors) };
  }

  try {
    const created = await createResource(resource, validated.payload);
    return { redirectTo: `${editHref(resource, created.id)}?saved=created` };
  } catch (error) {
    return { state: apiFailure(resource, error, true) };
  }
}

async function updateOutcome<R extends Resource>(resource: R, id: string, formData: FormData): Promise<Outcome> {
  const validated = validateUpdate(resource, formData);

  if (!validated.ok) {
    return { state: invalid(validated.fieldErrors) };
  }

  try {
    await updateResource(resource, id, validated.payload);
    return { state: { status: "success", message: "Saved", at: Date.now() } };
  } catch (error) {
    return { state: apiFailure(resource, error, false) };
  }
}

/** Create (id null) or update a record. Bound as `saveResourceAction.bind(null, resource, id)`. */
export async function saveResourceAction(resource: string, id: string | null, _previous: FormState, formData: FormData): Promise<FormState> {
  if (!isResource(resource)) {
    return invalid({}, "Unknown resource.");
  }

  const outcome = id === null ? await createOutcome(resource, formData) : await updateOutcome(resource, id, formData);

  if ("redirectTo" in outcome) {
    revalidatePath(listHref(resource));
    redirect(outcome.redirectTo);
  }

  if (id !== null && outcome.state.status === "success") {
    revalidatePath(listHref(resource));
    revalidatePath(editHref(resource, id));
  }

  return outcome.state;
}

async function referenceLookup(references: string[]): Promise<LabelLookup | undefined> {
  const resources = references.map((reference) => parseReference(reference).resource).filter((resource): resource is Resource => resource !== null);
  const loaded = await load(loadLabelLookup(resources));

  return loaded.ok ? loaded.data : undefined;
}

async function deleteFailure(resource: Resource, error: unknown): Promise<DeleteState> {
  if (!(error instanceof ApiRequestError)) {
    throw error;
  }

  if (error.status === 409) {
    const links = toReferenceLinks(error.references, await referenceLookup(error.references));
    return { status: "error", message: describeReferences(links), references: links };
  }

  if (error.status === 404) {
    return { status: "error", message: `This ${RESOURCE_META[resource].singular} was already deleted.`, references: [] };
  }

  return { status: "error", message: describeApiError(error), references: [] };
}

function deletedNotice(formData: FormData, id: string): string {
  const label = formData.get("label");

  return typeof label === "string" && label.length > 0 ? label : id;
}

/** Bound as `deleteResourceAction.bind(null, resource, id)`; the form carries a `label` for the notice. */
export async function deleteResourceAction(resource: string, id: string, _previous: DeleteState, formData: FormData): Promise<DeleteState> {
  if (!isResource(resource)) {
    return { status: "error", message: "Unknown resource.", references: [] };
  }

  try {
    await deleteResource(resource, id);
  } catch (error) {
    return deleteFailure(resource, error);
  }

  revalidatePath(listHref(resource));
  redirect(`${listHref(resource)}?deleted=${encodeURIComponent(deletedNotice(formData, id))}`);
}
