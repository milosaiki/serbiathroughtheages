import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/types/sync";

type InlineEditOptions = {
  /** State of the form's `useFormAction`. */
  state: ActionState;
  pending: boolean;
  /** DOM id of the input that takes focus when the form opens or a save fails. */
  inputId: string;
  /** Input name whose `fieldErrors` entry is the field's error. */
  field: string;
};

/**
 * Edit / cancel for a one-field inline form, as in the Wikipedia link panel. The form is "open for"
 * the state it was opened with, so a new success state closes it without an effect. Opening focuses
 * the input; Cancel, Escape or a successful save returns focus to the edit button. Only an error from
 * this editing session is shown, so reopening never starts with a stale one.
 */
export function useInlineEdit({ state, pending, inputId, field }: InlineEditOptions) {
  const [openedWith, setOpenedWith] = useState<ActionState | null>(null);
  const editing = openedWith !== null && (openedWith === state || state.status !== "success");
  const failure = editing && state !== openedWith && state.status === "error" ? state : null;
  const editRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (editing) {
      wasEditing.current = true;
      document.getElementById(inputId)?.focus();
      return;
    }

    if (wasEditing.current) {
      wasEditing.current = false;
      editRef.current?.focus();
    }
  }, [editing, inputId]);

  // A failed save keeps the form open; the cursor goes back to the field, whose error is read via aria-describedby.
  useEffect(() => {
    if (failure) {
      document.getElementById(inputId)?.focus();
    }
  }, [failure, inputId]);

  function open() {
    setOpenedWith(state);
  }

  function cancel() {
    setOpenedWith(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || pending) {
      return;
    }

    event.preventDefault();
    cancel();
  }

  const error = failure ? (failure.fieldErrors?.[field] ?? failure.fieldError ?? failure.message) : undefined;

  return { editing, error, open, cancel, onKeyDown, editRef };
}
