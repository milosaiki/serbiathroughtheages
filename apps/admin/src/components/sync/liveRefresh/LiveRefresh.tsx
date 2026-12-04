"use client";

import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import LiveRefreshView from "@/ui/sync/liveRefresh/LiveRefresh";

const INTERVAL_MS = 3000;

/** Refreshes the page every 3 s while a run is `running`; renders nothing once nothing is. */
export default function LiveRefresh({ active }: { active: boolean }) {
  const { live } = useLiveRefresh(active, INTERVAL_MS);

  if (!active) {
    return null;
  }

  return <LiveRefreshView live={live} />;
}
