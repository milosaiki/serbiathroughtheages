"use client";

import { useMemo } from "react";
import { IDLE } from "@/types/form";
import type { ActionState } from "@/types/sync";
import { setMediaHiddenAction } from "@/services/actions/sync";
import { useFormAction } from "@/hooks/useFormAction";
import MediaToggleView from "@/ui/wiki/mediaToggle/MediaToggle";

/** Hide / Unhide one image (PATCH /media/:id). The page refreshes with the new state. */
export default function MediaToggle({ id, hidden, alt, roleLabel }: { id: string; hidden: boolean; alt: string; roleLabel: string }) {
  const toggle = useMemo(() => setMediaHiddenAction.bind(null, id, !hidden), [id, hidden]);
  const { state, pending, onSubmit } = useFormAction<ActionState>(toggle, IDLE);

  return <MediaToggleView hidden={hidden} alt={alt} roleLabel={roleLabel} pending={pending} state={state} onSubmit={onSubmit} />;
}
