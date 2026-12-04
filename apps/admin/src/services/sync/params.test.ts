import { describe, expect, it } from "vitest";
import { hasFilters, parseSuggestionParams, queueHref, toListQuery, toQueryString } from "@/services/sync/params";

const RUN = "3f1c2a8e-5b7d-4c1e-9a2f-6d8e0b4c7a19";

describe("parseSuggestionParams", () => {
  it("defaults to pending with no filters", () => {
    expect(parseSuggestionParams({})).toEqual({ status: "pending" });
  });

  it("reads every valid filter", () => {
    const filters = parseSuggestionParams({ status: "accepted", kind: "field", entityType: "battles", entityId: "kosovo", runId: RUN, cursor: "abc123" });

    expect(filters).toEqual({ status: "accepted", kind: "field", entityType: "battles", entityId: "kosovo", runId: RUN, cursor: "abc123" });
  });

  it("drops invalid values one by one instead of failing the page", () => {
    const filters = parseSuggestionParams({ status: "deleted", kind: "nope", entityType: "reigns", entityId: "Not A Slug", runId: "12", cursor: "x".repeat(500), extra: "1" });

    expect(filters).toEqual({ status: "pending" });
  });

  it("takes the first of repeated params and ignores blanks", () => {
    expect(parseSuggestionParams({ kind: ["link", "event"], entityType: "  " })).toEqual({ status: "pending", kind: "link" });
  });
});

describe("api query", () => {
  it("passes filters, the cursor and the page size", () => {
    const query = toListQuery({ status: "pending", kind: "create", cursor: "c1" });

    expect(query).toEqual({ status: "pending", kind: "create", cursor: "c1", limit: 25 });
    expect(toQueryString(query)).toBe("?status=pending&limit=25&kind=create&cursor=c1");
  });
});

describe("queueHref", () => {
  it("keeps the default status out of the URL and encodes values", () => {
    expect(queueHref({ status: "pending" })).toBe("/suggestions");
    expect(queueHref({ status: "rejected", runId: RUN })).toBe(`/suggestions?status=rejected&runId=${RUN}`);
    expect(queueHref({ entityType: "people", entityId: "lazar", cursor: "a+b=" })).toBe("/suggestions?entityType=people&entityId=lazar&cursor=a%2Bb%3D");
  });
});

describe("hasFilters", () => {
  it("is false only for the default view", () => {
    expect(hasFilters({ status: "pending" })).toBe(false);
    expect(hasFilters({ status: "pending", cursor: "x" })).toBe(false);
    expect(hasFilters({ status: "pending", kind: "link" })).toBe(true);
    expect(hasFilters({ status: "superseded" })).toBe(true);
  });
});
