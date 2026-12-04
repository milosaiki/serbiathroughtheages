"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useAutoplay(active: number, count: number, advance: (index: number) => void, intervalMs = 3200) {
  const [playing, setPlaying] = useState(false);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!playing) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = activeRef.current + 1;
      if (next >= count) {
        setPlaying(false);
        return;
      }
      advance(next);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, count, advance, intervalMs]);

  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    advance(activeRef.current >= count - 1 ? 0 : activeRef.current + 1);
    setPlaying(true);
  }, [playing, advance, count]);

  return { playing, toggle, stop: () => setPlaying(false) };
}
