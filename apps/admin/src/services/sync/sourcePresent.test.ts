import { describe, expect, it } from "vitest";
import type { EntitySource, SyncRun, SyncSource } from "@srb/contracts";
import { latestScopedRun, runCountsText, runSummary, sourceHost, sourceRead, toEntityRunView, toSourceItem } from "@/services/sync/sourcePresent";

const NOW = Date.parse("2026-11-15T12:00:00.000Z");

const globalSource: SyncSource = {
  id: "s1",
  url: "https://en.wikipedia.org/wiki/History_of_Serbia",
  label: "History of Serbia",
  kind: "wikipedia",
  enabled: true,
  sort: 0,
  createdAt: "2026-11-01T00:00:00.000Z",
  lastReadAt: "2026-11-12T12:00:00.000Z",
  lastStatus: "ok",
  lastError: null,
};

const entitySource: EntitySource = {
  id: "e1",
  entityType: "people",
  entityId: "lazar",
  url: "https://www.britannica.com/biography/Lazar-Hrebeljanovic",
  label: "  ",
  kind: "web",
  createdAt: "2026-11-14T00:00:00.000Z",
  lastReadAt: null,
  lastStatus: null,
  lastError: null,
};

function run(overrides: Partial<SyncRun> = {}): SyncRun {
  return {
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
    scope: { entityType: "people", entityId: "lazar" },
    ...overrides,
  };
}

describe("sourceHost", () => {
  it("is the host without www., or the raw value", () => {
    expect(sourceHost("https://www.britannica.com/x")).toBe("britannica.com");
    expect(sourceHost("not a url")).toBe("not a url");
  });
});

describe("sourceRead", () => {
  it("says 'Never read' before the first read", () => {
    expect(sourceRead({ lastReadAt: null, lastStatus: null, lastError: null }, NOW)).toEqual({ tone: "never", text: "Never read", iso: null, exact: null, error: null });
  });

  it("shows a successful read as relative time with the exact time for the tooltip", () => {
    const read = sourceRead({ lastReadAt: "2026-11-12T12:00:00.000Z", lastStatus: "ok", lastError: null }, NOW);

    expect(read).toEqual({ tone: "ok", text: "Read 3 days ago", iso: "2026-11-12T12:00:00.000Z", exact: "12 Nov 2026, 12:00 UTC", error: null });
  });

  it("shows a failed read with its error", () => {
    const read = sourceRead({ lastReadAt: "2026-11-15T10:00:00.000Z", lastStatus: "error", lastError: "no readable text (the page may need JavaScript)" }, NOW);

    expect(read.tone).toBe("error");
    expect(read.text).toBe("Read failed 2 h ago");
    expect(read.error).toBe("no readable text (the page may need JavaScript)");
  });

  it("still reports a failure without a timestamp or details", () => {
    const read = sourceRead({ lastReadAt: null, lastStatus: "error", lastError: " " }, NOW);

    expect(read.text).toBe("Last read failed");
    expect(read.error).toBe("No details.");
  });
});

describe("toSourceItem", () => {
  it("formats a global source with its label, kind and enabled flag", () => {
    const item = toSourceItem(globalSource, NOW);

    expect(item).toMatchObject({ id: "s1", title: "History of Serbia", label: "History of Serbia", host: "en.wikipedia.org", href: globalSource.url, kind: "wikipedia", kindLabel: "Wikipedia", enabled: true });
  });

  it("titles an unlabelled per-record source by its host and has no enabled flag", () => {
    const item = toSourceItem(entitySource, NOW);

    expect(item).toMatchObject({ title: "britannica.com", label: null, kindLabel: "Web", enabled: null, read: { tone: "never", text: "Never read" } });
  });

  it("never turns an unsafe stored URL into an href", () => {
    const item = toSourceItem({ ...entitySource, url: "javascript:alert(1)" }, NOW);

    expect(item.href).toBeNull();
    expect(item.url).toBe("javascript:alert(1)");
  });

  it("derives the kind from the URL when the api sends an unknown one", () => {
    const item = toSourceItem({ ...globalSource, kind: "rss" as SyncSource["kind"] }, NOW);

    expect(item.kind).toBe("wikipedia");
  });
});

describe("latestScopedRun", () => {
  it("takes the newest run scoped to this record and ignores the rest", () => {
    const full = run({ id: "full", scope: null });
    const other = run({ id: "other", scope: { entityType: "people", entityId: "dusan" } });
    const mine = run({ id: "mine" });
    const older = run({ id: "older" });

    expect(latestScopedRun([full, other, mine, older], "people", "lazar")?.id).toBe("mine");
    expect(latestScopedRun([full, other], "people", "lazar")).toBeNull();
  });
});

describe("run summary", () => {
  it("counts what the run produced", () => {
    expect(runCountsText(run())).toBe("3 suggestions created, 1 image attached, no links created");
    expect(runSummary(run(), "person")).toBe("Last sync succeeded: 3 suggestions created, 1 image attached, no links created.");
  });

  it("has no clock while running, so polling doesn't re-announce it", () => {
    expect(runSummary(run({ status: "running", finishedAt: null }), "battle")).toBe("Syncing this battle…");
  });

  it("names partial and failed outcomes", () => {
    expect(runSummary(run({ status: "partial" }), "person")).toMatch(/^Last sync finished with problems: /);
    expect(runSummary(run({ status: "failed" }), "person")).toBe("Last sync failed.");
  });
});

describe("toEntityRunView", () => {
  it("formats counts and the Claude cost like the Sync screen", () => {
    const view = toEntityRunView(run(), "person");

    expect(view.counts).toEqual([
      { label: "Suggestions created", value: "3" },
      { label: "Images attached", value: "1" },
      { label: "Links created", value: "0" },
      { label: "Claude cost", value: "$0.04" },
    ]);
    expect(view.when).toBe("Finished 15 Nov 2026, 11:59 UTC");
    expect(view.href).toBe("/sync/r1");
    expect(view.llmSkipped).toBe(false);
  });

  it("marks a run without Claude as text extraction skipped", () => {
    const view = toEntityRunView(run({ llmEnabled: false }), "person");

    expect(view.llmSkipped).toBe(true);
    expect(view.counts.at(-1)).toEqual({ label: "Claude cost", value: "Skipped" });
  });

  it("shows the error of a failed run and the start time of a running one", () => {
    expect(toEntityRunView(run({ status: "failed", error: "Wikipedia returned 503" }), "person").error).toBe("Wikipedia returned 503");
    expect(toEntityRunView(run({ status: "failed", error: null }), "person").error).toBe("The run failed without details.");

    const running = toEntityRunView(run({ status: "running", finishedAt: null }), "person");
    expect(running.running).toBe(true);
    expect(running.when).toBe("Started 15 Nov 2026, 11:58 UTC");
    expect(running.error).toBeNull();
  });
});
