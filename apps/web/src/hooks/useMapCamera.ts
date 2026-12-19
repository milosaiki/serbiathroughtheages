"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HOME, cameraTransform, clampCamera, wheelScrollsPage, zoomAt, zoomLevel, type Camera, type Point } from "@/services/geo/camera";

/** Pixels of travel before a press becomes a drag, so a plain click still opens a pin or place. */
const SLOP = 5;
const BUTTON_STEP = 1.6;
/** Caps one mouse-wheel notch; trackpads send many small deltas. */
const WHEEL_MAX = 50;
/** Wheel events closer together than this belong to one gesture. */
const WHEEL_GESTURE_MS = 250;

function swallowClick(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Drag to pan, pinch or wheel to zoom, plus button zoom. Writes the transform straight to `.cam`
 * so following the pointer never re-renders React; only crossing a detail level does. `--z` carries the
 * scale to the CSS that keeps pins, labels and line widths at their own size while the land grows, and `--w`
 * the map's on-screen width, which decides whose name has room. Fully zoomed out,
 * wheeling down scrolls the page (the atlas steps), so the map never traps the reader.
 */
export function useMapCamera() {
  const camRef = useRef<HTMLDivElement>(null);
  const camera = useRef<Camera>(HOME);
  const [level, setLevel] = useState(zoomLevel(HOME.scale));

  const apply = useCallback((next: Camera, ease: boolean) => {
    const el = camRef.current;
    if (!el) {
      return;
    }
    const mapWidth = el.firstElementChild instanceof HTMLElement ? el.firstElementChild.offsetWidth : 0;
    camera.current = next;
    el.style.transform = cameraTransform(next);
    el.style.setProperty("--z", next.scale.toFixed(3));
    el.style.setProperty("--w", (mapWidth * next.scale).toFixed(0));
    setLevel(zoomLevel(next.scale));
    el.toggleAttribute("data-easing", ease);
    // Zoomed in, one finger pans the map; at rest it scrolls the page as before.
    el.style.touchAction = next.scale > 1 ? "none" : "pan-y";
  }, []);

  useEffect(() => {
    const el = camRef.current;
    const stage = el?.parentElement;
    if (!el || !stage) {
      return;
    }
    const size = () => ({ width: stage.clientWidth, height: stage.clientHeight });
    const local = (e: { clientX: number; clientY: number }): Point => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const pointers = new Map<number, Point>();
    let down: Point = { x: 0, y: 0 };
    let dragged = false;

    // `.cam` lets the pointer through (in the 3D context its flat box would sit over the tilted map),
    // so gestures are read on the stage, skipping the HUD controls that float above the map.
    const onMap = (e: Event) => e.target === stage || (e.target instanceof Node && el.contains(e.target));
    const onDown = (e: PointerEvent) => {
      if ((e.pointerType === "mouse" && e.button !== 0) || !onMap(e)) {
        return;
      }
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 1) {
        down = p;
        dragged = false;
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        return;
      }
      const cur = local(e);
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (!other && !dragged && distance(cur, down) < SLOP) {
        return;
      }
      pointers.set(e.pointerId, cur);
      dragged = true;
      el.setAttribute("data-moving", "");
      const cam = camera.current;
      const panned = clampCamera({ ...cam, x: cam.x + (cur.x - prev.x) / (other ? 2 : 1), y: cam.y + (cur.y - prev.y) / (other ? 2 : 1) }, size());
      if (!other) {
        apply(panned, false);
        return;
      }
      const mid = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 };
      apply(zoomAt(panned, cam.scale * (distance(cur, other) / Math.max(1, distance(prev, other))), mid, size()), false);
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || pointers.size > 0) {
        return;
      }
      el.removeAttribute("data-moving");
      if (!dragged) {
        return;
      }
      // The click that ends a drag must not open the pin under the pointer. It fires in this same
      // task, so drop the guard on the next one in case no click comes.
      window.addEventListener("click", swallowClick, true);
      setTimeout(() => window.removeEventListener("click", swallowClick, true), 0);
    };
    let lastZoom = -Infinity;
    const onWheel = (e: WheelEvent) => {
      // Not cancelable: the browser is already scrolling the page with this gesture.
      if (!e.cancelable || !onMap(e)) {
        return;
      }
      // Ctrl/⌘ would zoom the whole page, and a zoom-out that overshoots must not run on into a scroll.
      const held = e.ctrlKey || e.metaKey || e.timeStamp - lastZoom < WHEEL_GESTURE_MS;
      if (!held && wheelScrollsPage(camera.current.scale, e.deltaY)) {
        return;
      }
      e.preventDefault();
      lastZoom = e.timeStamp;
      const delta = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, e.deltaY));
      apply(zoomAt(camera.current, camera.current.scale * Math.exp(-delta * 0.01), local(e), size()), Math.abs(delta) === WHEEL_MAX);
    };
    /** Pins are links, which the browser would otherwise start dragging. */
    const onDragStart = (e: DragEvent) => e.preventDefault();

    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("dragstart", onDragStart);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("wheel", onWheel);
      el.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [apply]);

  const zoomBy = useCallback((factor: number) => {
    const stage = camRef.current?.parentElement;
    if (!stage) {
      return;
    }
    const size = { width: stage.clientWidth, height: stage.clientHeight };
    apply(zoomAt(camera.current, camera.current.scale * factor, { x: size.width / 2, y: size.height / 2 }, size), true);
  }, [apply]);

  return {
    camRef,
    level,
    zoomIn: () => zoomBy(BUTTON_STEP),
    zoomOut: () => zoomBy(1 / BUTTON_STEP),
    reset: () => apply(HOME, true),
  };
}
