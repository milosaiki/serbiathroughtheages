"use client";

import { useRouteLocale } from "@/hooks/useRouteLocale";
import { getMessages } from "@/services/i18n/messages";

export default function Loading() {
  const label = getMessages(useRouteLocale()).common.loading;
  return (
    <div className="page" style={{ paddingTop: 48 }} aria-busy="true" aria-label={label}>
      <div className="skel" style={{ height: 40, marginBottom: 36 }} />
      <div style={{ display: "flex", gap: 48, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 380px" }}>
          <div className="skel" style={{ height: 18, width: 180 }} />
          <div className="skel" style={{ height: 120, marginTop: 20 }} />
          <div className="skel" style={{ height: 80, marginTop: 20 }} />
        </div>
        <div className="skel" style={{ flex: "999 1 600px", aspectRatio: "1.45" }} />
      </div>
    </div>
  );
}
