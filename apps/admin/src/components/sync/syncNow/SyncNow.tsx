"use client";

import { IDLE } from "@/types/form";
import type { ActionState } from "@/types/sync";
import { startSyncAction } from "@/services/actions/sync";
import { useFormAction } from "@/hooks/useFormAction";
import SyncNowView from "@/ui/sync/syncNow/SyncNow";

/** "Sync now": POST /sync/runs. Disabled while a run is already going; a 409 race shows a message. */
export default function SyncNow({ running }: { running: boolean }) {
  const { state, pending, onSubmit } = useFormAction<ActionState>(startSyncAction, IDLE);

  return <SyncNowView pending={pending} running={running} state={state} onSubmit={onSubmit} />;
}
