"use client";

import { useMemo } from "react";
import type { Resource } from "@srb/contracts";
import { IDLE, type DeleteState } from "@/types/form";
import { deleteResourceAction } from "@/services/actions/resources";
import { useFormAction } from "@/hooks/useFormAction";
import { useTwoStepConfirm } from "@/hooks/useTwoStepConfirm";
import DeleteResourceView from "@/ui/resources/resource/deleteResource/DeleteResource";

type DeleteResourceProps = { resource: Resource; id: string; label: string; singular: string };

/** Inline two-step delete: "Delete…" reveals a confirm/cancel pair; Escape or Cancel backs out. */
export default function DeleteResource({ resource, id, label, singular }: DeleteResourceProps) {
  const remove = useMemo(() => deleteResourceAction.bind(null, resource, id), [resource, id]);
  const { state, pending, onSubmit } = useFormAction<DeleteState>(remove, IDLE);
  const confirm = useTwoStepConfirm(pending);

  return (
    <DeleteResourceView
      label={label}
      singular={singular}
      confirming={confirm.confirming}
      pending={pending}
      error={state.status === "error" ? state : null}
      onStart={confirm.start}
      onCancel={confirm.cancel}
      onKeyDown={confirm.onKeyDown}
      onSubmit={onSubmit}
      startRef={confirm.startRef}
      cancelRef={confirm.cancelRef}
    />
  );
}
