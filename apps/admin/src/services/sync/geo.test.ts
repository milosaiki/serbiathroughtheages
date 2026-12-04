import { describe, expect, it } from "vitest";
import { distanceKm, formatCoordinates, formatDistance, readCoordinates } from "@/services/sync/geo";

describe("distanceKm", () => {
  it("is zero for the same point", () => {
    expect(distanceKm({ lon: 20.46, lat: 44.82 }, { lon: 20.46, lat: 44.82 })).toBe(0);
  });

  it("matches the known Belgrade → Niš distance (about 200 km)", () => {
    const km = distanceKm({ lon: 20.4573, lat: 44.8176 }, { lon: 21.8958, lat: 43.3209 });

    expect(km).toBeGreaterThan(198);
    expect(km).toBeLessThan(204);
  });

  it("is symmetric and handles the antimeridian", () => {
    const a = { lon: 179.5, lat: 0 };
    const b = { lon: -179.5, lat: 0 };

    expect(distanceKm(a, b)).toBeCloseTo(distanceKm(b, a), 9);
    expect(distanceKm(a, b)).toBeCloseTo(111.2, 0);
  });
});

describe("readCoordinates", () => {
  it("reads { lon, lat } objects and [lon, lat] pairs", () => {
    expect(readCoordinates({ lon: 20.9, lat: 43.6 })).toEqual({ lon: 20.9, lat: 43.6 });
    expect(readCoordinates([20.9, 43.6])).toEqual({ lon: 20.9, lat: 43.6 });
  });

  it("rejects missing, non-numeric and out-of-range values", () => {
    expect(readCoordinates(null)).toBeNull();
    expect(readCoordinates({ lon: "20", lat: 43 })).toBeNull();
    expect(readCoordinates({ lon: 200, lat: 43 })).toBeNull();
    expect(readCoordinates({ lon: 20, lat: Number.NaN })).toBeNull();
    expect(readCoordinates([1, 2, 3])).toBeNull();
  });
});

describe("formatting", () => {
  it("puts latitude first", () => {
    expect(formatCoordinates({ lon: 20.95643, lat: 43.48651 })).toBe("43.4865, 20.9564");
  });

  it("rounds distances for display", () => {
    expect(formatDistance(0.04)).toBe("< 0.1 km");
    expect(formatDistance(3.456)).toBe("3.5 km");
    expect(formatDistance(1234.4)).toBe("1,234 km");
  });
});
