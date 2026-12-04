// Coordinate helpers for "coordinates" field suggestions ({ lon, lat } pairs).

export type Coordinates = { lon: number; lat: number };

const EARTH_RADIUS_KM = 6371.0088;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function inRange(point: Coordinates): boolean {
  return point.lon >= -180 && point.lon <= 180 && point.lat >= -90 && point.lat <= 90;
}

/** Reads a `{ lon, lat }` object (or a `[lon, lat]` pair); null when it is not valid coordinates. */
export function readCoordinates(value: unknown): Coordinates | null {
  if (Array.isArray(value) && value.length === 2 && isFiniteNumber(value[0]) && isFiniteNumber(value[1])) {
    const pair = { lon: value[0], lat: value[1] };
    return inRange(pair) ? pair : null;
  }

  if (typeof value !== "object" || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (!isFiniteNumber(record.lon) || !isFiniteNumber(record.lat)) {
    return null;
  }

  const point = { lon: record.lon, lat: record.lat };

  return inRange(point) ? point : null;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle (haversine) distance in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "43.6431, 20.8956": latitude first, as maps and Wikipedia display it. */
export function formatCoordinates(point: Coordinates): string {
  return `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`;
}

/** "12 km", "3.4 km", "< 0.1 km". */
export function formatDistance(km: number): string {
  if (km < 0.1) {
    return "< 0.1 km";
  }

  if (km < 10) {
    return `${km.toFixed(1)} km`;
  }

  return `${Math.round(km).toLocaleString("en-US")} km`;
}
