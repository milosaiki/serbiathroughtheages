import { describe, expect, it } from "vitest";
import { ApiRequestError, parseApiError } from "@/services/api/errors";
import { classifyDecisionError, decisionErrorMessage, isUnavailable, shouldRefresh, sourceFailure } from "@/services/sync/errors";

function conflict(code: unknown, message = "Conflict"): ApiRequestError {
  return parseApiError(409, { statusCode: 409, error: "Conflict", message, code });
}

describe("classifyDecisionError", () => {
  it("maps a 409 suggestion_stale answer and asks for a refresh", () => {
    const error = conflict("suggestion_stale");
    const failure = classifyDecisionError(error);

    expect(failure).toBe("stale");
    expect(shouldRefresh(failure)).toBe(true);
    expect(decisionErrorMessage(failure, error)).toMatch(/out of date/);
  });

  it("maps suggestion_not_pending to 'decided'", () => {
    const error = conflict("suggestion_not_pending");

    expect(classifyDecisionError(error)).toBe("decided");
    expect(shouldRefresh("decided")).toBe(true);
    expect(decisionErrorMessage("decided", error)).toMatch(/already decided/);
  });

  it("maps id_taken to 'taken' without a refresh", () => {
    expect(classifyDecisionError(conflict("id_taken"))).toBe("taken");
    expect(shouldRefresh("taken")).toBe(false);
  });

  it("ignores the message text: a 409 without a known code is 'other'", () => {
    expect(classifyDecisionError(conflict(undefined, "Suggestion is stale"))).toBe("other");
    expect(classifyDecisionError(conflict("something_new", "Suggestion is not pending"))).toBe("other");
  });

  it("maps 404, 400 and everything else", () => {
    expect(classifyDecisionError(new ApiRequestError(404, "Not found"))).toBe("missing");
    expect(classifyDecisionError(new ApiRequestError(400, "Validation failed"))).toBe("invalid");
    expect(classifyDecisionError(new ApiRequestError(500, "boom"))).toBe("other");
    expect(decisionErrorMessage("other", new ApiRequestError(500, "boom"))).toMatch(/internal error/);
  });
});

describe("isUnavailable", () => {
  it("is true for 404 and 501 only", () => {
    expect(isUnavailable(new ApiRequestError(404, "Cannot GET /v1/admin/sync/runs"))).toBe(true);
    expect(isUnavailable(new ApiRequestError(501, "Not implemented"))).toBe(true);
    expect(isUnavailable(new ApiRequestError(500, "boom"))).toBe(false);
    expect(isUnavailable(new Error("x"))).toBe(false);
  });
});

describe("sourceFailure", () => {
  const names = { url: "sourceUrl", label: "sourceLabel" };

  it("maps source_exists to the URL field", () => {
    expect(sourceFailure(conflict("source_exists"), names)).toEqual({ message: "That URL is already a source.", fieldErrors: { sourceUrl: "That URL is already a source." } });
  });

  it("maps source_limit to a form-level message", () => {
    const error = parseApiError(400, { statusCode: 400, message: "Too many sources", code: "source_limit" });

    expect(sourceFailure(error, names)).toEqual({ message: "A record can have at most 10 sources.", fieldErrors: {} });
  });

  it("maps sync_running to the try-again message", () => {
    expect(sourceFailure(conflict("sync_running"), names).message).toBe("A sync is already running. Try again when it finishes.");
  });

  it("keys 400 validation issues by input name", () => {
    const error = parseApiError(400, { statusCode: 400, message: "Validation failed", issues: [{ path: "url", message: "Use a full https:// URL" }, { path: "label", message: "Too long" }] });

    expect(sourceFailure(error, names)).toEqual({ message: "Check the highlighted field.", fieldErrors: { sourceUrl: "Use a full https:// URL", sourceLabel: "Too long" } });
  });

  it("falls back to the api's own message", () => {
    expect(sourceFailure(parseApiError(400, { statusCode: 400, message: "Bad host" }), names)).toEqual({ message: "Bad host", fieldErrors: {} });
    expect(sourceFailure(parseApiError(503, {}), names).message).toBe("The api hit an internal error. Try again in a moment.");
    expect(sourceFailure(parseApiError(404, {}), names).message).toMatch(/no longer exists/);
  });
});
