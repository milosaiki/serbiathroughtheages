"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Markup contract with `ui/atlas/ruler/Ruler.tsx`: every band carries its era id. */
const BAND_ATTR = "data-band";

type Handler = React.PointerEventHandler<HTMLDivElement>;
export type ScrubHandlers = {
  onPointerDown: Handler;
  onPointerMove: Handler;
  onPointerUp: Handler;
  onPointerCancel: Handler;
  onLostPointerCapture: Handler;
};

function distanceTo(rect: DOMRect, x: number): number {
  if (x < rect.left) {
    return rect.left - x;
  }
  if (x > rect.right) {
    return x - rect.right;
  }
  return 0;
}

/** The band under (or nearest to) the pointer's x: the ruler is one wide target, not a row of slivers. */
function bandAt(ruler: HTMLElement, x: number): string | null {
  let nearest: { id: string; distance: number } | null = null;
  for (const band of Array.from(ruler.querySelectorAll<HTMLElement>(`[${BAND_ATTR}]`))) {
    const distance = distanceTo(band.getBoundingClientRect(), x);
    if (!nearest || distance < nearest.distance) {
      nearest = { id: band.getAttribute(BAND_ATTR) ?? "", distance };
    }
  }
  return nearest?.id || null;
}

/**
 * Press-and-drag era selection on the century ruler. While the pointer is down the band under it is
 * previewed; releasing commits it, cancelling (or a vertical page scroll taking over) discards it.
 * Keyboard activation stays on the band buttons themselves.
 */
export function useRulerScrub(onSelect: (eraId: string) => void) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const preview = useCallback((id: string | null) => {
    previewRef.current = id;
    setPreviewId(id);
  }, []);

  const onPointerDown = useCallback<Handler>(
    (e) => {
      if (e.button !== 0) {
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      preview(bandAt(e.currentTarget, e.clientX));
    },
    [preview],
  );

  const onPointerMove = useCallback<Handler>(
    (e) => {
      if (previewRef.current === null) {
        return;
      }
      const id = bandAt(e.currentTarget, e.clientX);
      if (id !== previewRef.current) {
        preview(id);
      }
    },
    [preview],
  );

  const onPointerUp = useCallback<Handler>(() => {
    const id = previewRef.current;
    preview(null);
    if (id) {
      onSelectRef.current(id);
    }
  }, [preview]);

  const discard = useCallback<Handler>(() => preview(null), [preview]);

  /** Band buttons stay the keyboard path; pointer presses already committed through the ruler (click detail > 0). */
  const onBandClick = useCallback((id: string, detail: number) => {
    if (detail !== 0) {
      return;
    }
    onSelectRef.current(id);
  }, []);

  const handlers: ScrubHandlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: discard, onLostPointerCapture: discard };
  return { previewId, handlers, onBandClick };
}
