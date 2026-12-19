import { describe, expect, it } from "vitest";
import { HOME, MAX_SCALE, clampCamera, wheelScrollsPage, zoomAt, zoomLevel } from "./camera";

const size = { width: 800, height: 600 };
/** Where a stage point lands on screen under `.cam`'s transform (origin 50% 53%). */
function project(cam: { x: number; y: number; scale: number }, p: { x: number; y: number }) {
  const ox = size.width * 0.5;
  const oy = size.height * 0.53;
  return { x: ox + cam.x + cam.scale * (p.x - ox), y: oy + cam.y + cam.scale * (p.y - oy) };
}

describe("zoomAt", () => {
  it("keeps the point under the cursor fixed", () => {
    const cursor = { x: 620, y: 150 };
    const once = zoomAt(HOME, 2, cursor, size);
    const content = { x: 400 + (cursor.x - 400 - once.x) / 2, y: 318 + (cursor.y - 318 - once.y) / 2 };
    expect(project(once, content).x).toBeCloseTo(cursor.x);
    expect(project(once, content).y).toBeCloseTo(cursor.y);
    const twice = zoomAt(once, 3, cursor, size);
    expect(project(twice, content).x).toBeCloseTo(cursor.x);
    expect(project(twice, content).y).toBeCloseTo(cursor.y);
  });

  it("clamps the scale and leaves the camera still at the limit", () => {
    const max = zoomAt(HOME, 99, { x: 100, y: 100 }, size);
    expect(max.scale).toBe(MAX_SCALE);
    expect(zoomAt(max, 99, { x: 700, y: 500 }, size)).toEqual(max);
    expect(zoomAt(HOME, 0.2, { x: 100, y: 100 }, size)).toEqual(HOME);
  });
});

describe("clampCamera", () => {
  it("lets the map travel further the more it is zoomed", () => {
    expect(clampCamera({ x: 5000, y: -5000, scale: 1 }, size)).toEqual({ x: 400, y: -300, scale: 1 });
    expect(clampCamera({ x: 5000, y: -5000, scale: 2 }, size)).toEqual({ x: 800, y: -600, scale: 2 });
  });
});

describe("wheelScrollsPage", () => {
  it("leaves the page scrollable only when wheeling down fully zoomed out", () => {
    expect(wheelScrollsPage(HOME.scale, 100)).toBe(true);
    expect(wheelScrollsPage(HOME.scale, -100)).toBe(false);
    expect(wheelScrollsPage(2, 100)).toBe(false);
    expect(wheelScrollsPage(MAX_SCALE, -100)).toBe(false);
  });
});

describe("zoomLevel", () => {
  it("names places only once the reader has zoomed in", () => {
    expect(zoomLevel(HOME.scale)).toBe("overview");
    expect(zoomLevel(MAX_SCALE)).toBe("names");
  });
});
