import type { LonLat } from "@/types/history";

export const MAP_W = 608;
export const MAP_H = 457.6;
/** Samples in the morphing shape. Enough that a long coastline does not visibly snap when the exact ring takes over. */
export const SHAPE_POINTS = 720;

export type Point = [number, number];

export function project(lon: number, lat: number): Point {
  return [(lon - 13) * 38, (47 - lat) * 52];
}

export function toPercent(lon: number, lat: number): { x: number; y: number } {
  const [x, y] = project(lon, lat);
  return { x: (x / MAP_W) * 100, y: (y / MAP_H) * 100 };
}

export function ringToPoints(ring: LonLat[] | null | undefined): string {
  if (!ring) {
    return "";
  }
  return ring.map(([lon, lat]) => project(lon, lat).map((v) => v.toFixed(1)).join(",")).join(" ");
}

export function shapeToPoints(shape: Point[]): string {
  return shape.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
}

function signedArea(pts: Point[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area;
}

export function resample(ring: LonLat[], count = SHAPE_POINTS): Point[] {
  const pts = ring.map(([lon, lat]) => project(lon, lat));
  if (signedArea(pts) < 0) {
    pts.reverse();
  }
  const cumulative = [0];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    cumulative.push(cumulative[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const total = cumulative[pts.length];
  const out: Point[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const t = (k / count) * total;
    while (cumulative[seg + 1] < t) {
      seg++;
    }
    const a = pts[seg];
    const b = pts[(seg + 1) % pts.length];
    const f = (t - cumulative[seg]) / (cumulative[seg + 1] - cumulative[seg] || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

export function centroid(shape: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of shape) {
    x += p[0];
    y += p[1];
  }
  return [x / shape.length, y / shape.length];
}

export function collapsed(at: Point, count = SHAPE_POINTS): Point[] {
  return Array.from({ length: count }, () => [at[0], at[1]] as Point);
}

export function alignTo(from: Point[], to: Point[]): Point[] {
  const n = from.length;
  let best = 0;
  let bestDist = Infinity;
  for (let shift = 0; shift < n; shift += 2) {
    let d = 0;
    for (let i = 0; i < n; i += 4) {
      const p = from[i];
      const q = to[(i + shift) % n];
      d += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    }
    if (d < bestDist) {
      bestDist = d;
      best = shift;
    }
  }
  return Array.from({ length: n }, (_, j) => to[(j + best) % n]);
}

export function lerpShape(from: Point[], to: Point[], t: number, out: Point[]): Point[] {
  for (let i = 0; i < from.length; i++) {
    out[i][0] = from[i][0] + (to[i][0] - from[i][0]) * t;
    out[i][1] = from[i][1] + (to[i][1] - from[i][1]) * t;
  }
  return out;
}
