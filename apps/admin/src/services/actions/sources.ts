"use server";

import { refresh, revalidatePath } from "next/cache";
import { entitySourceCreateSchema, syncSourceCreateSchema, syncSourceUpdateSchema, type SyncEntityType } from "@srb/contracts";
import type { ActionState } from "@/types/sync";
import { ApiRequestError } from "@/services/api/errors";
import { friendlyError } from "@/services/forms/issues";
import { editHref } from "@/services/resources/meta";
import { isSyncEntityType } from "@/services/sync/entities";
import { sourceFailure } from "@/services/sync/errors";
import { isEntityId, isOpaqueId } from "@/services/sync/ids";
import { SOURCE_FIELDS, readSourceForm, readSourceUpdate } from "@/services/sync/sourceForm";
import { createEntitySource, createSyncSource, deleteEntitySource, deleteSyncSource, syncEntity, updateSyncSource } from "@/services/sync/sources";

// Bound arguments come from the client, so every id is checked before it reaches an api path.

const SOURCES_PAGE = "/sources";

function rethrowUnlessApi(error: unknown): ApiRequestError {
  if (error instanceof ApiRequestError) {
    return error;
  }

  throw error;
}

function failed(message: string, fieldErrors?: Record<string, string>): ActionState {
  return { status: "error", message, fieldErrors };
}

function apiFailed(error: unknown): ActionState {
  const failure = sourceFailure(rethrowUnlessApi(error), SOURCE_FIELDS);

  return failed(failure.message, failure.fieldErrors);
}

function isEntity(entityType: unknown, entityId: unknown): entityType is SyncEntityType {
  return isSyncEntityType(entityType) && isEntityId(entityId);
}

/** The edit page shows the record's sources and runs; the current route re-renders in place. */
function refreshEntity(entityType: SyncEntityType, entityId: string): void {
  revalidatePath(editHref(entityType, entityId));
  refresh();
}

function refreshSources(): void {
  revalidatePath(SOURCES_PAGE);
  refresh();
}

// ---- global sources ---------------------------------------------------------------------------

/** POST /sync/sources from the add form (`sourceUrl`, optional `sourceLabel`). */
export async function createSyncSourceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const form = readSourceForm(syncSourceCreateSchema, formData);

  if (!form.ok) {
    return failed("Check the highlighted field.", form.fieldErrors);
  }

  try {
    await createSyncSource(form.body);
  } catch (error) {
    return apiFailed(error);
  }

  refreshSources();
  return { status: "success", message: "Source added. The next full sync reads it." };
}

/** PATCH /sync/sources/:id with `enabled` ("true"/"false") and/or `sourceLabel` (blank clears it). Bound as `.bind(null, id)`. */
export async function updateSyncSourceAction(id: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!isOpaqueId(id)) {
    return failed("Unknown source.");
  }

  const parsed = syncSourceUpdateSchema.safeParse(readSourceUpdate(formData), { error: friendlyError });

  if (!parsed.success) {
    return failed(parsed.error.issues[0]?.message ?? "Check the source.");
  }

  if (Object.keys(parsed.data).length === 0) {
    return failed("Nothing to change.");
  }

  let enabled: boolean;

  try {
    enabled = (await updateSyncSource(id, parsed.data)).enabled;
  } catch (error) {
    return apiFailed(error);
  }

  refreshSources();

  if (parsed.data.enabled === undefined) {
    return { status: "success", message: "Label saved." };
  }

  return { status: "success", message: enabled ? "Enabled: runs read this source." : "Disabled: runs skip this source." };
}

/** DELETE /sync/sources/:id. A source that is already gone counts as removed. */
export async function deleteSyncSourceAction(id: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  if (!isOpaqueId(id)) {
    return failed("Unknown source.");
  }

  try {
    await deleteSyncSource(id);
  } catch (error) {
    const apiError = rethrowUnlessApi(error);

    if (apiError.status !== 404) {
      return apiFailed(apiError);
    }
  }

  refreshSources();
  return { status: "success", message: "Source removed." };
}

// ---- per-record sources -----------------------------------------------------------------------

/** POST /entity-sources/:entityType/:entityId. Bound as `.bind(null, entityType, entityId)`. */
export async function createEntitySourceAction(entityType: string, entityId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!isEntity(entityType, entityId)) {
    return failed("Unknown record.");
  }

  const form = readSourceForm(entitySourceCreateSchema, formData);

  if (!form.ok) {
    return failed("Check the highlighted field.", form.fieldErrors);
  }

  try {
    await createEntitySource(entityType, entityId, form.body);
  } catch (error) {
    return apiFailed(error);
  }

  refreshEntity(entityType, entityId);
  return { status: "success", message: "Source added. The next sync of this record reads it." };
}

/** DELETE /entity-sources/:entityType/:entityId/:id. Bound as `.bind(null, entityType, entityId, id)`. */
export async function deleteEntitySourceAction(entityType: string, entityId: string, id: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  if (!isEntity(entityType, entityId) || !isOpaqueId(id)) {
    return failed("Unknown source.");
  }

  try {
    await deleteEntitySource(entityType, entityId, id);
  } catch (error) {
    const apiError = rethrowUnlessApi(error);

    if (apiError.status !== 404) {
      return apiFailed(apiError);
    }
  }

  refreshEntity(entityType, entityId);
  return { status: "success", message: "Source removed." };
}

// ---- per-record sync --------------------------------------------------------------------------

/** POST /sync/entities/:entityType/:entityId. A 409 (another run is going) shows inline. */
export async function syncEntityAction(entityType: string, entityId: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  if (!isEntity(entityType, entityId)) {
    return failed("Unknown record.");
  }

  try {
    await syncEntity(entityType, entityId);
  } catch (error) {
    const result = apiFailed(error);
    refreshEntity(entityType, entityId);
    return result;
  }

  revalidatePath("/sync");
  refreshEntity(entityType, entityId);
  return { status: "success", message: "Sync started." };
}
