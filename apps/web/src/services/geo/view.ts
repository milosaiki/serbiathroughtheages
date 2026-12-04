import type { LonLat } from "@/types/history";
import { MAP_H, MAP_W, toPercent } from "./projection";

export type MapViewId = "tilted" | "rotated" | "flat";

/** The view's name is an interface string: `Messages["map"]["views"]`. */
export type MapView = {
  id: MapViewId;
  /** CSS width of the map plane inside a size container (cqw/cqh units). */
  width: string;
  rotation: string;
  billboard: string;
  north: number;
};

const PRESETS: Record<MapViewId, { tilt: number; turn: number; zoom: number }> = {
  tilted: { tilt: 40, turn: 0, zoom: 1.0 },
  rotated: { tilt: 42, turn: -9, zoom: 1.05 },
  flat: { tilt: 0, turn: 0, zoom: 1.0 },
};

const MAX_OVERSCAN = 1.55;

export const VIEW_ORDER: MapViewId[] = ["tilted", "rotated", "flat"];

function projectedSize(tilt: number, turn: number): { w: number; h: number } {
  const a = (tilt * Math.PI) / 180;
  const b = (turn * Math.PI) / 180;
  const cb = Math.abs(Math.cos(b));
  const sb = Math.abs(Math.sin(b));
  return { w: (MAP_W * cb + MAP_H * sb) / MAP_W, h: ((MAP_W * sb + MAP_H * cb) * Math.cos(a)) / MAP_W };
}

export function mapView(id: MapViewId): MapView {
  const { tilt, turn, zoom } = PRESETS[id];
  const { w, h } = projectedSize(tilt, turn);
  const fitWidth = (100 / w) * zoom;
  const fillHeight = (96 / h) * zoom;
  return {
    id,
    width: `min(max(${fitWidth.toFixed(2)}cqw, ${fillHeight.toFixed(2)}cqh), ${(fitWidth * MAX_OVERSCAN).toFixed(2)}cqw)`,
    rotation: `rotateX(${tilt}deg) rotateZ(${turn}deg)`,
    billboard: `rotateZ(${-turn}deg) rotateX(${-tilt}deg)`,
    north: turn,
  };
}

export function nextView(id: MapViewId): MapViewId {
  return VIEW_ORDER[(VIEW_ORDER.indexOf(id) + 1) % VIEW_ORDER.length];
}

const PAN_STRENGTH = 0.75;
const DEFAULT_FOCUS = toPercent(20.6, 43.6);

/** Centre of the ring's extent. Unlike a vertex average, it does not drift towards a finely traced coastline. */
function extentCentre(border: LonLat[]): { x: number; y: number } {
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [lon, lat] of border) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return toPercent((west + east) / 2, (south + north) / 2);
}

/** In-plane translation (percent of plane size) that brings the state towards the centre of the view. */
export function cameraPan(border: LonLat[] | null): { x: number; y: number } {
  const focus = border && border.length > 0 ? extentCentre(border) : DEFAULT_FOCUS;
  return { x: (50 - focus.x) * PAN_STRENGTH, y: (50 - focus.y) * PAN_STRENGTH };
}
