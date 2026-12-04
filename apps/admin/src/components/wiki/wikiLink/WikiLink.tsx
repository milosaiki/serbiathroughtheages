"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SyncEntityType } from "@srb/contracts";
import { IDLE } from "@/types/form";
import { fieldId } from "@/services/forms/issues";
import type { ActionState } from "@/types/sync";
import { setWikiLinkAction, unlinkWikiAction } from "@/services/actions/sync";
import { useFormAction } from "@/hooks/useFormAction";
import { useTwoStepConfirm } from "@/hooks/useTwoStepConfirm";
import WikiLinkView from "@/ui/wiki/wikiLink/WikiLink";

const TITLE_ID = fieldId("wikipediaTitle");

type WikiLinkProps = { entityType: SyncEntityType; entityId: string; currentTitle: string | null };

/** "Change link" (PUT, shows a 400 inline) and two-step "Unlink" (DELETE) for the Wikipedia panel. */
export default function WikiLink({ entityType, entityId, currentTitle }: WikiLinkProps) {
  const setLink = useMemo(() => setWikiLinkAction.bind(null, entityType, entityId), [entityType, entityId]);
  const unlink = useMemo(() => unlinkWikiAction.bind(null, entityType, entityId), [entityType, entityId]);
  const linkAction = useFormAction<ActionState>(setLink, IDLE);
  const unlinkAction = useFormAction<ActionState>(unlink, IDLE);
  const confirm = useTwoStepConfirm(unlinkAction.pending);
  // The form is "open for" the state it was opened with: a new success state closes it without an effect.
  const [openedWith, setOpenedWith] = useState<ActionState | null>(null);
  const editing = openedWith !== null && (openedWith === linkAction.state || linkAction.state.status !== "success");
  const editRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  const { close } = confirm;
  const unlinkState = unlinkAction.state;

  // Opening the form focuses the title; closing it returns focus to "Change link".
  useEffect(() => {
    if (editing) {
      wasEditing.current = true;
      document.getElementById(TITLE_ID)?.focus();
      return;
    }

    if (wasEditing.current) {
      wasEditing.current = false;
      editRef.current?.focus();
    }
  }, [editing]);

  // A successful unlink removes the Unlink button: close the confirm and focus "Link an article".
  useEffect(() => {
    if (unlinkState.status !== "success") {
      return;
    }

    close();
    const frame = window.requestAnimationFrame(() => editRef.current?.focus());

    return () => window.cancelAnimationFrame(frame);
  }, [unlinkState, close]);

  return (
    <WikiLinkView
      currentTitle={currentTitle}
      editing={editing}
      confirming={confirm.confirming && currentTitle !== null}
      setState={linkAction.state}
      unlinkState={unlinkAction.state}
      setPending={linkAction.pending}
      unlinkPending={unlinkAction.pending}
      onEdit={() => setOpenedWith(linkAction.state)}
      onCancelEdit={() => setOpenedWith(null)}
      onSubmitLink={linkAction.onSubmit}
      onStartUnlink={confirm.start}
      onCancelUnlink={confirm.cancel}
      onUnlinkKeyDown={confirm.onKeyDown}
      onSubmitUnlink={unlinkAction.onSubmit}
      editRef={editRef}
      unlinkRef={confirm.startRef}
      cancelUnlinkRef={confirm.cancelRef}
    />
  );
}
