"use client";

import { useRouteLocale } from "@/hooks/useRouteLocale";
import { getMessages } from "@/services/i18n/messages";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const m = getMessages(useRouteLocale());
  return (
    <div className="page" role="alert" style={{ paddingTop: 96 }}>
      <div className="eyebrow">{m.error.eyebrow}</div>
      <h1 className="disp" style={{ fontSize: 44, margin: "14px 0 10px" }}>{m.error.title}</h1>
      <p className="muted" style={{ maxWidth: 520, lineHeight: 1.6 }}>{m.error.body}</p>
      <button type="button" className="ctl solid" style={{ marginTop: 20 }} onClick={reset}>{m.common.tryAgain}</button>
    </div>
  );
}
