"use client";

import { useEffect, useMemo, useRef } from "react";
import { IDLE } from "@/types/form";
import type { ActionState, SourceScope } from "@/types/sync";
import { fieldId } from "@/services/forms/issues";
import { createEntitySourceAction, createSyncSourceAction } from "@/services/actions/sources";
import { SOURCE_FIELDS } from "@/services/sync/sourceForm";
import { useFormAction } from "@/hooks/useFormAction";
import AddSourceView from "@/ui/sources/addSource/AddSource";

type AddSourceProps = { scope: SourceScope; urlHint: string };

const URL_ID = fieldId(SOURCE_FIELDS.url);

/** The first input with an error, in form order. */
function firstInvalidId(state: ActionState): string | null {
  if (state.status !== "error" || !state.fieldErrors) {
    return null;
  }

  const names = [SOURCE_FIELDS.url, SOURCE_FIELDS.label].filter((name) => state.fieldErrors?.[name] !== undefined);

  return names.length > 0 ? fieldId(names[0]) : null;
}

/**
 * Add a source (global list or one record's). A success clears the form and keeps focus on the URL
 * for the next one; a field error focuses that field, whose error is read through aria-describedby.
 */
export default function AddSource({ scope, urlHint }: AddSourceProps) {
  const entityType = scope.kind === "entity" ? scope.entityType : null;
  const entityId = scope.kind === "entity" ? scope.entityId : null;

  const create = useMemo(() => {
    if (entityType === null || entityId === null) {
      return createSyncSourceAction;
    }

    return createEntitySourceAction.bind(null, entityType, entityId);
  }, [entityType, entityId]);

  const { state, pending, onSubmit } = useFormAction<ActionState>(create, IDLE);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      document.getElementById(URL_ID)?.focus();
      return;
    }

    const invalid = firstInvalidId(state);

    if (invalid) {
      document.getElementById(invalid)?.focus();
    }
  }, [state]);

  return (
    <AddSourceView
      label="Add a source"
      urlField={SOURCE_FIELDS.url}
      labelField={SOURCE_FIELDS.label}
      urlHint={urlHint}
      state={state}
      pending={pending}
      onSubmit={onSubmit}
      formRef={formRef}
    />
  );
}
