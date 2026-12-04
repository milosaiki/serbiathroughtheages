"use client";

import { useMemo } from "react";
import type { SyncEntityType } from "@srb/contracts";
import { IDLE } from "@/types/form";
import type { ActionState, EntityRunView } from "@/types/sync";
import { syncEntityAction } from "@/services/actions/sources";
import { useFormAction } from "@/hooks/useFormAction";
import LiveRefresh from "@/components/sync/liveRefresh/LiveRefresh";
import EntitySyncView from "@/ui/wiki/entitySync/EntitySync";

type EntitySyncProps = { entityType: SyncEntityType; entityId: string; singular: string; run: EntityRunView | null; queueHref: string };

/**
 * POST /sync/entities/:entityType/:entityId. Disabled while this record's latest run is going; the
 * page polls (LiveRefresh) until it finishes. A 409 (any run already active) shows inline.
 */
export default function EntitySync({ entityType, entityId, singular, run, queueHref }: EntitySyncProps) {
  const start = useMemo(() => syncEntityAction.bind(null, entityType, entityId), [entityType, entityId]);
  const { state, pending, onSubmit } = useFormAction<ActionState>(start, IDLE);
  const running = run?.running ?? false;

  return <EntitySyncView singular={singular} run={run} state={state} pending={pending} onSubmit={onSubmit} queueHref={queueHref} live={<LiveRefresh active={running} />} />;
}
