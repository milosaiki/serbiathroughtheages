import { describe, expect, it } from "vitest";
import { fieldLabel, formatRelative, truncate } from "@/services/sync/format";

const NOW = Date.parse("2026-11-15T12:00:00.000Z");

describe("formatRelative", () => {
  it.each([
    ["2026-11-15T11:59:40.000Z", "just now"],
    ["2026-11-15T11:55:00.000Z", "5 min ago"],
    ["2026-11-15T09:00:00.000Z", "3 h ago"],
    ["2026-11-14T10:00:00.000Z", "yesterday"],
    ["2026-11-12T12:00:00.000Z", "3 days ago"],
  ])("%s → %s", (iso, expected) => {
    expect(formatRelative(iso, NOW)).toBe(expected);
  });

  it("falls back to the UTC date after 30 days and for future times", () => {
    expect(formatRelative("2026-09-01T03:00:00.000Z", NOW)).toBe("on 1 Sept 2026, 03:00 UTC");
    expect(formatRelative("2026-11-16T12:00:00.000Z", NOW)).toMatch(/^on 16 Nov 2026/);
  });

  it("shows a dash for an unparseable timestamp", () => {
    expect(formatRelative("not a date", NOW)).toBe("—");
  });
});

describe("truncate", () => {
  it("keeps short text and collapses whitespace", () => {
    expect(truncate("  Prince\n of   Serbia ", 40)).toBe("Prince of Serbia");
  });

  it("cuts at a word boundary with an ellipsis", () => {
    expect(truncate("Lazar Hrebeljanović was a medieval Serbian ruler", 24)).toBe("Lazar Hrebeljanović was…");
  });
});

describe("fieldLabel", () => {
  it("labels text fields like the edit forms", () => {
    expect(fieldLabel("bio")).toBe("Biography");
    expect(fieldLabel("serbianSide")).toBe("Serbian side");
    expect(fieldLabel("unknownField")).toBe("unknownField");
  });
});
