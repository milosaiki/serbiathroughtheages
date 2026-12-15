import { MAP_H, MAP_W } from "./projection";

/** A box in screen pixels around a marker's foot (y grows downwards). */
export type Box = { left: number; right: number; top: number; bottom: number };
/** A map marker (percent of the plane): what always shows, and the name that shows once there is room. */
export type Marker = { x: number; y: number; icon: Box; name: Box | null };

/** The tilted views squash the map's height by about cos(40°); flat has more room than this assumes. */
const SQUASH = (MAP_H / MAP_W) * 0.76;
const NEVER = 1e6;

/** Map width (px) from which two intervals `gap` map-widths apart stop touching. */
function clearFrom(gap: number, a: [number, number], b: [number, number]): number {
  if (gap === 0) {
    return a[1] <= b[0] || b[1] <= a[0] ? 0 : NEVER;
  }
  const reach = gap > 0 ? a[1] - b[0] : b[1] - a[0];
  return Math.min(NEVER, Math.max(0, reach / Math.abs(gap)));
}

/** Boxes keep their size while the map grows, so once apart on either axis they stay apart. */
function apartFrom(a: Marker, boxA: Box, b: Marker, boxB: Box): number {
  const x = clearFrom((b.x - a.x) / 100, [boxA.left, boxA.right], [boxB.left, boxB.right]);
  const y = clearFrom(((b.y - a.y) / 100) * SQUASH, [boxA.top, boxA.bottom], [boxB.top, boxB.bottom]);
  return Math.min(x, y);
}

/** For each marker, the on-screen map width from which its name fits. Earlier markers win a contested spot. */
export function nameWidths(markers: Marker[]): number[] {
  return markers.map((m, i) => {
    const { name } = m;
    if (!name) {
      return 0;
    }
    return Math.max(0, ...markers.flatMap((other, j) => {
      if (j === i) {
        return [];
      }
      const icon = apartFrom(m, name, other, other.icon);
      return other.name && j < i ? [icon, apartFrom(m, name, other, other.name)] : [icon];
    }));
  });
}
