import { describe, expect, it } from "vitest";
import { nameWidths, type Marker } from "./labels";

const icon = { left: -10, right: 10, top: -30, bottom: 0 };
const name = { left: -40, right: 40, top: -50, bottom: -34 };
const at = (x: number, y: number): Marker => ({ x, y, icon, name });

describe("nameWidths", () => {
  it("shows a lone name at any size", () => {
    expect(nameWidths([at(50, 50)])).toEqual([0]);
  });

  it("holds the later of two neighbours back until their names clear", () => {
    // Same latitude, 10% apart: the 80px names clear at 800px of map width; name and icon never share a row.
    const [first, second] = nameWidths([at(40, 50), at(50, 50)]);
    expect(first).toBe(0);
    expect(second).toBeCloseTo(800);
    expect(nameWidths([at(50, 50), at(40, 50)])[1]).toBeCloseTo(800);
  });

  it("never shows a name that shares its spot with an earlier one", () => {
    expect(nameWidths([at(50, 50), at(50, 50)])[1]).toBeGreaterThan(100_000);
  });
});
