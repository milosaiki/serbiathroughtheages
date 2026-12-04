"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { placePopover, type Box } from "@/services/geo/popover";

/** Markup contract with `ui/atlas/map/Map.tsx`: the marker and its popover carry the place id. */
const ANCHOR_ATTR = "data-place-anchor";
const POPOVER_ATTR = "data-place-popover";

function relativeBox(el: Element, stage: DOMRect): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left - stage.left, top: r.top - stage.top, width: r.width, height: r.height };
}

function findAnchor(stage: HTMLElement, id: string): HTMLElement | null {
  return stage.querySelector<HTMLElement>(`[${ANCHOR_ATTR}="${CSS.escape(id)}"]`);
}

function findPopover(stage: HTMLElement, id: string): HTMLElement | null {
  return stage.querySelector<HTMLElement>(`[${POPOVER_ATTR}="${CSS.escape(id)}"]`);
}

/** Writes position straight to the DOM so following the 3D map each frame never re-renders React. */
function position(stage: HTMLElement, id: string) {
  const anchor = findAnchor(stage, id);
  const popover = findPopover(stage, id);
  if (!anchor || !popover) {
    return;
  }
  const bounds = stage.getBoundingClientRect();
  const place = placePopover(relativeBox(anchor, bounds), { width: popover.offsetWidth, height: popover.offsetHeight }, bounds);
  popover.style.translate = `${place.x.toFixed(1)}px ${place.y.toFixed(1)}px`;
  popover.style.setProperty("--caret", `${place.caret.toFixed(1)}px`);
  popover.style.visibility = place.visible ? "visible" : "hidden";
  popover.dataset.side = place.side;
}

function isInsidePlaceUi(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(`[${ANCHOR_ATTR}], [${POPOVER_ATTR}]`));
}

/** Keeps the selected place's popover pinned to its map marker; closes on Escape or an outside press. */
export function usePlacePopover(selectedId: string | null, onClose: () => void) {
  const stageRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !selectedId) {
      return;
    }
    let frame = 0;
    const tick = () => {
      position(stage, selectedId);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [selectedId]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !selectedId) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") {
        return;
      }
      findAnchor(stage, selectedId)?.focus();
      onCloseRef.current();
    };
    const onPointer = (e: PointerEvent) => {
      if (isInsidePlaceUi(e.target)) {
        return;
      }
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [selectedId]);

  /** Close from inside the popover, handing focus back to the marker that opened it. */
  const close = useCallback(() => {
    const stage = stageRef.current;
    if (stage && selectedId) {
      findAnchor(stage, selectedId)?.focus();
    }
    onCloseRef.current();
  }, [selectedId]);

  return { stageRef, close };
}
