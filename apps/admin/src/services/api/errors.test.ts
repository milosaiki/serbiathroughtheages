import { describe, expect, it } from "vitest";
import { ApiRequestError, describeApiError, parseApiError, unreachableError } from "@/services/api/errors";

describe("parseApiError", () => {
  it("reads a full ApiError body", () => {
    const error = parseApiError(400, {
      statusCode: 400,
      error: "Bad Request",
      message: "Validation failed",
      issues: [{ path: "events.2.text", message: "Required" }],
    });

    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.status).toBe(400);
    expect(error.message).toBe("Validation failed");
    expect(error.issues).toEqual([{ path: "events.2.text", message: "Required" }]);
    expect(error.references).toEqual([]);
  });

  it("reads 409 references", () => {
    const error = parseApiError(409, { statusCode: 409, error: "Conflict", message: "In use", references: ["battles:kosovo", "reigns:abc", 7] });

    expect(error.references).toEqual(["battles:kosovo", "reigns:abc"]);
  });

  it("reads a known error code and drops unknown ones", () => {
    expect(parseApiError(409, { message: "Busy", code: "sync_running" }).code).toBe("sync_running");
    expect(parseApiError(409, { message: "Taken", code: "id_taken" }).code).toBe("id_taken");
    expect(parseApiError(409, { message: "x", code: "made_up" }).code).toBeNull();
    expect(parseApiError(409, { message: "x", code: 7 }).code).toBeNull();
    expect(parseApiError(400, { message: "x" }).code).toBeNull();
  });

  it("drops malformed issues and defaults a missing path to the form", () => {
    const error = parseApiError(400, { message: "Bad", issues: [{ message: "No path" }, { path: "x" }, "nope", null] });

    expect(error.issues).toEqual([{ path: "", message: "No path" }]);
  });

  it("joins array messages (Nest default shape)", () => {
    expect(parseApiError(400, { message: ["a", "b"] }).message).toBe("a; b");
  });

  it("falls back to a status message for non-object or empty bodies", () => {
    expect(parseApiError(500, null).message).toBe("The api hit an internal error");
    expect(parseApiError(429, "too many").message).toMatch(/Too many/);
    expect(parseApiError(418, { message: "" }).message).toBe("Request failed (418)");
    expect(parseApiError(404, []).issues).toEqual([]);
  });
});

describe("unreachableError", () => {
  it("uses status 0 and distinguishes timeouts", () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";

    expect(unreachableError(timeout).isUnreachable).toBe(true);
    expect(unreachableError(timeout).message).toMatch(/did not respond/);
    expect(unreachableError(new TypeError("fetch failed")).message).toMatch(/Could not reach/);
  });
});

describe("describeApiError", () => {
  it("hides 5xx detail and passes other messages through", () => {
    expect(describeApiError(new ApiRequestError(500, "Internal error"))).toMatch(/internal error/i);
    expect(describeApiError(new ApiRequestError(404, "Era not found"))).toBe("Era not found");
  });
});
