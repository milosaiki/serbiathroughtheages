import { describe, expect, it } from "vitest";
import { loginPath, maxAgeFrom, safeNextPath } from "@/services/session/cookie";

describe("safeNextPath", () => {
  it("keeps same-origin paths", () => {
    expect(safeNextPath("/battles/kosovo?x=1")).toBe("/battles/kosovo?x=1");
  });

  it("rejects absolute, protocol-relative and non-string targets", () => {
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });

  it("never sends the user back to login or the session handler", () => {
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/login?next=/x")).toBe("/");
    expect(safeNextPath("/session/expired")).toBe("/");
    expect(safeNextPath("/loginx")).toBe("/loginx");
  });
});

describe("maxAgeFrom", () => {
  it("counts whole seconds until expiry, never negative", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");

    expect(maxAgeFrom("2026-01-01T08:00:00Z", now)).toBe(8 * 3600);
    expect(maxAgeFrom("2025-12-31T00:00:00Z", now)).toBe(0);
    expect(maxAgeFrom("not a date", now)).toBe(8 * 3600);
  });
});

describe("loginPath", () => {
  it("adds next and expired only when meaningful", () => {
    expect(loginPath(null, false)).toBe("/login");
    expect(loginPath("/", true)).toBe("/login?expired=1");
    expect(loginPath("/eras/raska", true)).toBe("/login?next=%2Feras%2Fraska&expired=1");
  });
});
