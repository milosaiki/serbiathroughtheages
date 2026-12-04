import { describe, expect, it, vi } from "vitest";
import { handleRevalidate, isValidSecret, parseRevalidateBody, type RevalidateInput } from "./revalidateService";

const SECRET = "dev-revalidate-secret-change-me";

function input(overrides: Partial<RevalidateInput> = {}): RevalidateInput {
  return { expectedSecret: SECRET, providedSecret: SECRET, rawBody: JSON.stringify({ tags: ["atlas"] }), revalidate: vi.fn(), ...overrides };
}

describe("isValidSecret", () => {
  it("accepts the exact secret", () => {
    expect(isValidSecret(SECRET, SECRET)).toBe(true);
  });

  it("rejects a wrong secret of the same length", () => {
    expect(isValidSecret(SECRET, SECRET.replace(/.$/, "X"))).toBe(false);
  });

  it("rejects secrets of a different length without throwing", () => {
    expect(isValidSecret(SECRET, "short")).toBe(false);
    expect(isValidSecret(SECRET, `${SECRET}-longer`)).toBe(false);
  });

  it("rejects a missing or empty secret", () => {
    expect(isValidSecret(SECRET, null)).toBe(false);
    expect(isValidSecret(SECRET, "")).toBe(false);
  });
});

describe("parseRevalidateBody", () => {
  it("accepts the atlas tag and de-duplicates", () => {
    expect(parseRevalidateBody(JSON.stringify({ tags: ["atlas", "atlas"] }))).toEqual(["atlas"]);
  });

  it.each([
    ["invalid JSON", "{tags:"],
    ["an empty body", ""],
    ["an unknown tag", JSON.stringify({ tags: ["users"] })],
    ["an empty tag list", JSON.stringify({ tags: [] })],
    ["a non-array tags field", JSON.stringify({ tags: "atlas" })],
    ["unknown keys", JSON.stringify({ tags: ["atlas"], path: "/" })],
    ["a non-object", JSON.stringify(["atlas"])],
  ])("rejects %s", (_label, raw) => {
    expect(parseRevalidateBody(raw)).toBeNull();
  });
});

describe("handleRevalidate", () => {
  it("revalidates known tags with a valid secret", () => {
    const revalidate = vi.fn();
    const result = handleRevalidate(input({ revalidate }));
    expect(result).toEqual({ status: 200, body: { revalidated: ["atlas"] } });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith("atlas");
  });

  it("returns 503 when no secret is configured", () => {
    const revalidate = vi.fn();
    expect(handleRevalidate(input({ expectedSecret: undefined, revalidate })).status).toBe(503);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("returns 401 for a bad or missing secret before looking at the body", () => {
    const revalidate = vi.fn();
    expect(handleRevalidate(input({ providedSecret: "nope", rawBody: "garbage", revalidate })).status).toBe(401);
    expect(handleRevalidate(input({ providedSecret: null, revalidate })).status).toBe(401);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("returns 400 for a bad body", () => {
    const revalidate = vi.fn();
    expect(handleRevalidate(input({ rawBody: JSON.stringify({ tags: ["other"] }), revalidate })).status).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
  });
});
