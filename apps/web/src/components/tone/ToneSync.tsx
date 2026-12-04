"use client";

import { useEffect } from "react";
import type { PeriodTone } from "@/types/history";
import { useToneStore } from "@/store/toneStore";

export function useApplyTone(tone: PeriodTone, eraId: string | null = null) {
  const setTone = useToneStore((s) => s.setTone);
  useEffect(() => {
    document.documentElement.dataset.tone = tone;
    setTone(tone, eraId);
  }, [tone, eraId, setTone]);
}

// False through the server render and the first hydration; client navigations after that never need the script.
let hasHydrated = false;

/**
 * The root layout can't know a page's tone, so the server HTML starts on the default. On a full page load the inline
 * script sets the page's tone while the document is still parsing, before first paint. On client navigation the
 * script is skipped (React never runs scripts it creates) and the effect applies the tone.
 */
export default function ToneSync({ tone, eraId = null }: { tone: PeriodTone; eraId?: string | null }) {
  const withScript = !hasHydrated;
  useApplyTone(tone, eraId);

  useEffect(() => {
    hasHydrated = true;
  }, []);

  if (!withScript) {
    return null;
  }

  return <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.tone=${JSON.stringify(tone)}` }} />;
}
