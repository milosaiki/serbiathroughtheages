import { describe, expect, it } from "vitest";
import type { MediaImage, Suggestion, SyncEntityType, SyncRun } from "@srb/contracts";
import { FULL_RUN_SCOPE, runScope, toMediaView, toMediaViews, toRunRow, toSuggestionCard } from "@/services/sync/present";

const base = { runId: "r", status: "pending", createdAt: "2026-11-15T10:00:00.000Z", decidedAt: null, decidedBy: null, evidence: null } as const;

describe("toSuggestionCard", () => {
  it("formats a coordinates diff as lat, lon with the distance", () => {
    const suggestion: Suggestion = {
      ...base,
      id: "s1",
      kind: "field",
      origin: "wikidata",
      entityType: "battles",
      entityId: "kosovo",
      sourceUrl: "https://www.wikidata.org/wiki/Q181947",
      proposal: { field: "coordinates", current: { lon: 21.1, lat: 42.7 }, proposed: { lon: 21.1, lat: 42.8 } },
    };
    const card = toSuggestionCard(suggestion, (resource, id) => (resource === "battles" && id === "kosovo" ? "Battle of Kosovo (1389)" : undefined));

    expect(card.body).toEqual({ kind: "field", field: "Coordinates", current: "42.7000, 21.1000", proposed: "42.8000, 21.1000", distance: "11 km", long: false });
    expect(card.target).toEqual({ label: "Battle of Kosovo (1389)", href: "/battles/kosovo" });
    expect(card.sourceLabel).toBe("Open on Wikidata");
  });

  it("drops unsafe source and proposal URLs and keeps markup as text", () => {
    const suggestion: Suggestion = {
      ...base,
      id: "s2",
      kind: "link",
      origin: "llm",
      entityType: "people",
      entityId: "lazar",
      sourceUrl: "javascript:alert(1)",
      evidence: "<b>quoted</b>",
      proposal: { wikipediaTitle: "<script>x</script>", wikidataId: null, url: "https://evil.example/wiki/Lazar" },
    };
    const card = toSuggestionCard(suggestion);

    expect(card.sourceUrl).toBeNull();
    expect(card.sourceLabel).toBeNull();
    expect(card.body).toEqual({ kind: "link", title: "<script>x</script>", url: null });
    expect(card.evidence).toBe("<b>quoted</b>");
  });

  it("renders a drafted biography as long text with an excerpt summary and the source host", () => {
    const bio = "Lazar Hrebeljanović was a medieval Serbian ruler who created the largest and most powerful state on the territory of the disintegrated Serbian Empire.";
    const suggestion: Suggestion = {
      ...base,
      id: "s4",
      kind: "field",
      origin: "llm",
      entityType: "people",
      entityId: "lazar",
      sourceUrl: "https://www.britannica.com/biography/Lazar-Hrebeljanovic",
      evidence: "created the largest and most powerful state",
      proposal: { field: "bio", current: "Prince of Serbia.", proposed: bio },
    };
    const card = toSuggestionCard(suggestion);

    expect(card.body).toMatchObject({ kind: "field", field: "Biography", current: "Prince of Serbia.", proposed: bio, long: true });
    expect(card.summary).toMatch(/^Biography: “Lazar Hrebeljanović was a medieval Serbian ruler .*…”$/);
    expect(card.summary.length).toBeLessThan(110);
    expect(card.sourceUrl).toBe("https://www.britannica.com/biography/Lazar-Hrebeljanovic");
    expect(card.sourceLabel).toBe("Open on britannica.com");
    expect(card.sourceHost).toBe("britannica.com");
  });

  it("keeps non-Wikimedia links off Wikidata facts", () => {
    const suggestion: Suggestion = {
      ...base,
      id: "s5",
      kind: "field",
      origin: "wikidata",
      entityType: "people",
      entityId: "lazar",
      sourceUrl: "https://evil.example/Q1",
      proposal: { field: "life", current: "1329–1389", proposed: "c. 1329–1389" },
    };
    const card = toSuggestionCard(suggestion);

    expect(card.sourceUrl).toBeNull();
    expect(card.sourceHost).toBeNull();
    expect(card.body).toMatchObject({ long: false });
    expect(card.summary).toBe("Life: 1329–1389 → c. 1329–1389");
  });

  it("links a create draft to the prefilled create form", () => {
    const suggestion: Suggestion = {
      ...base,
      id: "s 3",
      kind: "create",
      origin: "llm",
      entityType: "places",
      entityId: null,
      sourceUrl: "https://en.wikipedia.org/wiki/Gra%C4%8Danica_Monastery",
      proposal: { resource: "places", wikipediaTitle: "Gračanica Monastery", draft: { name: "Gračanica", kind: "monastery" } },
    };
    const card = toSuggestionCard(suggestion);

    expect(card.body.kind === "create" && card.body.reviewHref).toBe("/places/new?fromSuggestion=s%203");
    expect(card.summary).toBe("New place: Gračanica");
  });
});

describe("toMediaView", () => {
  const image: MediaImage = {
    id: "m1",
    entityType: "places",
    entityId: "studenica",
    role: "image",
    file: "Studenica_monastery.jpg",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Studenica_monastery.jpg",
    originalUrl: "https://upload.wikimedia.org/a.jpg",
    thumbUrl: "https://upload.wikimedia.org/thumb/a.jpg",
    width: 640,
    height: 427,
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    artist: "  ",
    credit: null,
    hidden: false,
    fetchedAt: "2026-11-09T03:02:00.000Z",
  };

  it("keeps safe URLs, derives alt text and treats a blank artist as unknown", () => {
    expect(toMediaView(image)).toMatchObject({ src: "https://upload.wikimedia.org/thumb/a.jpg", alt: "Studenica monastery", artist: null, width: 640, height: 427 });
  });

  it("renders no image for another host", () => {
    expect(toMediaView({ ...image, thumbUrl: "https://evil.example/a.jpg" }).src).toBeNull();
  });

  it("labels the role, as a portrait on people", () => {
    expect(toMediaView(image)).toMatchObject({ role: "image", roleLabel: "Image" });
    expect(toMediaView({ ...image, entityType: "people", entityId: "lazar" }).roleLabel).toBe("Portrait");
    expect(toMediaView({ ...image, role: "coat-of-arms" }).roleLabel).toBe("Coat of arms");
    expect(toMediaView({ ...image, role: "flag" }).roleLabel).toBe("Flag");
  });

  it("orders images by role and keeps the api order within a role", () => {
    const images: MediaImage[] = [
      { ...image, id: "flag", role: "flag" },
      { ...image, id: "arms", role: "coat-of-arms" },
      { ...image, id: "img-1", role: "image" },
      { ...image, id: "img-2", role: "image" },
    ];

    expect(toMediaViews(images).map((view) => view.id)).toEqual(["img-1", "img-2", "arms", "flag"]);
  });
});

describe("runScope", () => {
  it("says a full run covered all sources", () => {
    expect(runScope(null)).toEqual({ kind: "full", text: "All sources" });
    expect(FULL_RUN_SCOPE).toBe("All sources");
  });

  it("names a per-record run by the singular label and id, linking to the edit page", () => {
    expect(runScope({ entityType: "people", entityId: "stefan-nemanja" })).toEqual({ kind: "record", text: "Person · stefan-nemanja", href: "/people/stefan-nemanja" });
    expect(runScope({ entityType: "dynasties", entityId: "nemanjic" })).toEqual({ kind: "record", text: "Dynasty · nemanjic", href: "/dynasties/nemanjic" });
    expect(runScope({ entityType: "battles", entityId: "kosovo-1389" }).text).toBe("Battle · kosovo-1389");
  });

  it("keeps an entity type this admin doesn't know as text, without a link", () => {
    expect(runScope({ entityType: "monasteries" as SyncEntityType, entityId: "studenica" })).toEqual({ kind: "record", text: "monasteries · studenica", href: null });
  });
});

describe("toRunRow scope", () => {
  const run: SyncRun = {
    id: "r1",
    trigger: "manual",
    triggeredBy: "admin@example.com",
    status: "succeeded",
    startedAt: "2026-11-15T11:58:00.000Z",
    finishedAt: "2026-11-15T11:59:00.000Z",
    stats: {
      sectionsRead: 4,
      entitiesMatched: 1,
      linksCreated: 0,
      imagesAttached: 1,
      suggestionsCreated: 3,
      llmCalls: 1,
      llmCacheHits: 0,
      llmInputTokens: 9000,
      llmOutputTokens: 700,
      llmCostUsd: 0.0412,
      warnings: [],
    },
    error: null,
    llmEnabled: true,
    scope: { entityType: "places", entityId: "studenica" },
  };

  it("carries what the run covered", () => {
    expect(toRunRow(run).scope).toEqual({ kind: "record", text: "Place · studenica", href: "/places/studenica" });
    expect(toRunRow({ ...run, scope: null }).scope.kind).toBe("full");
  });

  it("treats a run from an api without scope as a full run", () => {
    const legacy = { ...run, scope: undefined } as unknown as SyncRun;

    expect(toRunRow(legacy).scope).toEqual({ kind: "full", text: "All sources" });
  });
});
