"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Resource as ResourceName } from "@srb/contracts";
import { IDLE, type FormState } from "@/types/form";
import type { FormMode, FormModel, ReferenceOptions } from "@/types/resource";
import { saveResourceAction } from "@/services/actions/resources";
import { acceptCreateSuggestionAction } from "@/services/actions/sync";
import { useFormAction } from "@/hooks/useFormAction";
import ResourceView from "@/ui/resources/resource/Resource";

type ResourceProps = {
  model: FormModel;
  options: ReferenceOptions;
  id: string | null;
  singular: string;
  listHref: string;
  publicUrl: string | null;
  /** Notice carried over a redirect, e.g. "Created" after a create. */
  initialNotice: string | null;
  /** Create drafted from a suggestion: submitting accepts it (POST /suggestions/:id/accept) instead of a plain create. */
  fromSuggestion?: string | null;
};

function successOf(state: FormState, initialNotice: string | null) {
  if (state.status === "success") {
    return { message: state.message, at: new Date(state.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
  }

  if (state.status === "idle" && initialNotice) {
    return { message: initialNotice, at: null };
  }

  return null;
}

function saveActionFor(resource: ResourceName, id: string | null, fromSuggestion: string | null) {
  if (fromSuggestion && id === null) {
    return acceptCreateSuggestionAction.bind(null, fromSuggestion, resource);
  }

  return saveResourceAction.bind(null, resource, id);
}

/** Create/edit form: validation, pending state and focus management around the save action. */
export default function Resource({ model, options, id, singular, listHref, publicUrl, initialNotice, fromSuggestion = null }: ResourceProps) {
  const resource: ResourceName = model.resource;
  const save = useMemo(() => saveActionFor(resource, id, fromSuggestion), [resource, id, fromSuggestion]);
  const { state, pending, onSubmit } = useFormAction<FormState>(save, IDLE);
  const summaryRef = useRef<HTMLDivElement>(null);
  const mode: FormMode = id === null ? "create" : "update";

  useEffect(() => {
    if (state.status !== "error") {
      return;
    }

    summaryRef.current?.focus();
  }, [state]);

  return (
    <ResourceView
      model={model}
      options={options}
      mode={mode}
      singular={singular}
      listHref={listHref}
      errors={state.status === "error" ? state.fieldErrors : {}}
      errorMessage={state.status === "error" ? state.message : null}
      success={successOf(state, initialNotice)}
      publicUrl={publicUrl}
      pending={pending}
      onSubmit={onSubmit}
      summaryRef={summaryRef}
    />
  );
}
