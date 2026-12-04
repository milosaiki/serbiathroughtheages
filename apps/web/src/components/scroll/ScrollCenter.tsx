"use client";

import { useEffect } from "react";

/** Opens a horizontally overflowing region at its centre, where a centred tree's root sits, instead of at its left edge. */
export default function ScrollCenter({ targetId }: { targetId: string }) {
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el || el.scrollWidth <= el.clientWidth) {
      return;
    }
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [targetId]);

  return null;
}
