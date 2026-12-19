/** The reader's own pan and zoom, layered over the era camera (`view.ts`). Offsets are stage pixels. */
export type Camera = { x: number; y: number; scale: number };
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export const MIN_SCALE = 1;
export const MAX_SCALE = 6;
/** From here in, places and battles have room to show their names without hovering. */
const NAMES_SCALE = 2.2;
export const HOME: Camera = { x: 0, y: 0, scale: 1 };
/** Where the map plane sits in the stage (`.plane` left/top in Map.tsx); `.cam` scales around it. */
const ORIGIN: Point = { x: 0.5, y: 0.53 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keeps the map's centre on stage: the further in, the further it may travel. */
export function clampCamera(cam: Camera, size: Size): Camera {
  const scale = clamp(cam.scale, MIN_SCALE, MAX_SCALE);
  const rx = (size.width * scale) / 2;
  const ry = (size.height * scale) / 2;
  return { scale, x: clamp(cam.x, -rx, rx), y: clamp(cam.y, -ry, ry) };
}

/** Zooms to `scale` while the stage point `at` (px from the stage's top-left) stays where it is on screen. */
export function zoomAt(cam: Camera, scale: number, at: Point, size: Size): Camera {
  const next = clamp(scale, MIN_SCALE, MAX_SCALE);
  const k = next / cam.scale;
  const cx = at.x - size.width * ORIGIN.x;
  const cy = at.y - size.height * ORIGIN.y;
  return clampCamera({ scale: next, x: cx - k * (cx - cam.x), y: cy - k * (cy - cam.y) }, size);
}

/** Fully zoomed out there is nothing left to zoom, so wheeling down belongs to the page. */
export function wheelScrollsPage(scale: number, deltaY: number): boolean {
  return scale <= MIN_SCALE && deltaY >= 0;
}

export type ZoomLevel = "overview" | "names";

export function zoomLevel(scale: number): ZoomLevel {
  return scale < NAMES_SCALE ? "overview" : "names";
}

export function cameraTransform(cam: Camera): string {
  return `translate(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px) scale(${cam.scale.toFixed(3)})`;
}
