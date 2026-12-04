import { describe, expect, it } from "vitest";
import { placePopover } from "./popover";

const bounds = { width: 800, height: 600 };
const popup = { width: 300, height: 160 };

describe("placePopover", () => {
  it("centres the popup above the anchor when there is room", () => {
    const p = placePopover({ left: 390, top: 300, width: 20, height: 30 }, popup, bounds);
    expect(p.side).toBe("top");
    expect(p.x).toBe(250);
    expect(p.y).toBe(300 - 10 - 160);
    expect(p.caret).toBe(150);
    expect(p.visible).toBe(true);
  });

  it("flips below when the anchor is near the top", () => {
    const p = placePopover({ left: 390, top: 60, width: 20, height: 30 }, popup, bounds);
    expect(p.side).toBe("bottom");
    expect(p.y).toBe(60 + 30 + 10);
  });

  it("clamps to the left edge and moves the caret to the anchor", () => {
    const p = placePopover({ left: 20, top: 300, width: 20, height: 30 }, popup, bounds);
    expect(p.x).toBe(12);
    expect(p.caret).toBe(18);
  });

  it("keeps the caret inside the popup when the anchor is at the far right", () => {
    const p = placePopover({ left: 790, top: 300, width: 20, height: 30 }, popup, bounds);
    expect(p.x).toBe(800 - 300 - 12);
    expect(p.caret).toBe(300 - 16);
  });

  it("stays inside the bounds when neither side fits", () => {
    const p = placePopover({ left: 390, top: 120, width: 20, height: 30 }, { width: 300, height: 500 }, { width: 800, height: 400 });
    expect(p.y).toBeGreaterThanOrEqual(12);
  });

  it("reports an anchor outside the bounds as hidden", () => {
    const p = placePopover({ left: -100, top: 300, width: 20, height: 30 }, popup, bounds);
    expect(p.visible).toBe(false);
  });
});
