"use client";

import { useMemo } from "react";
import { IDLE } from "@/types/form";
import type { ActionState, SourceItem, SourceScope } from "@/types/sync";
import { deleteEntitySourceAction, deleteSyncSourceAction, updateSyncSourceAction } from "@/services/actions/sources";
import { ENABLED_FIELD, SOURCE_FIELDS, labelInputId } from "@/services/sync/sourceForm";
import { useFormAction } from "@/hooks/useFormAction";
import { useInlineEdit } from "@/hooks/useInlineEdit";
import { useTwoStepConfirm } from "@/hooks/useTwoStepConfirm";
import SourceRowView from "@/ui/sources/sourceRow/SourceRow";

type SourceRowProps = { row: SourceItem; scope: SourceScope };

const REMOVE_NOTES: Record<SourceScope["kind"], string> = {
  global: "Runs stop reading it.",
  entity: "The next sync of this record won't read it.",
};

/**
 * One source: inline label edit and enabled switch (global sources only; the api has no update for
 * per-record ones) and two-step remove. The page refreshes with the new list.
 */
export default function SourceRow({ row, scope }: SourceRowProps) {
  const entityType = scope.kind === "entity" ? scope.entityType : null;
  const entityId = scope.kind === "entity" ? scope.entityId : null;
  const inputId = labelInputId(row.id);

  const remove = useMemo(() => {
    if (entityType === null || entityId === null) {
      return deleteSyncSourceAction.bind(null, row.id);
    }

    return deleteEntitySourceAction.bind(null, entityType, entityId, row.id);
  }, [entityType, entityId, row.id]);
  const update = useMemo(() => updateSyncSourceAction.bind(null, row.id), [row.id]);

  const removeAction = useFormAction<ActionState>(remove, IDLE);
  const toggleAction = useFormAction<ActionState>(update, IDLE);
  const labelAction = useFormAction<ActionState>(update, IDLE);
  const confirm = useTwoStepConfirm(removeAction.pending);
  const edit = useInlineEdit({ state: labelAction.state, pending: labelAction.pending, inputId, field: SOURCE_FIELDS.label });

  const labelEdit =
    scope.kind === "global"
      ? {
          field: SOURCE_FIELDS.label,
          inputId,
          editing: edit.editing,
          pending: labelAction.pending,
          error: edit.error,
          onEdit: edit.open,
          onCancel: edit.cancel,
          onKeyDown: edit.onKeyDown,
          onSubmit: labelAction.onSubmit,
          editRef: edit.editRef,
        }
      : null;

  return (
    <SourceRowView
      row={row}
      enabledField={ENABLED_FIELD}
      removeNote={REMOVE_NOTES[scope.kind]}
      confirming={confirm.confirming}
      labelEdit={labelEdit}
      toggleState={toggleAction.state}
      removeState={removeAction.state}
      togglePending={toggleAction.pending}
      removePending={removeAction.pending}
      onSubmitToggle={toggleAction.onSubmit}
      onStartRemove={confirm.start}
      onCancelRemove={confirm.cancel}
      onRemoveKeyDown={confirm.onKeyDown}
      onSubmitRemove={removeAction.onSubmit}
      removeRef={confirm.startRef}
      cancelRemoveRef={confirm.cancelRef}
    />
  );
}
