// Sources and per-record runs → display-ready view models. Pure. Source URLs pass `safeExternalUrl`
// before they become an href; labels, URLs and read errors otherwise stay plain text.

import { SOURCE_KINDS, sourceKindOf, type EntitySource, type SourceKind, type SyncEntityType, type SyncRun, type SyncSource } from "@srb/contracts";
import type { EntityRunView, RunStat, SourceItem, SourceRead } from "@/types/sync";
import { RUN_STATUS_LABELS, SOURCE_KIND_LABELS, formatCost, formatDateTime, formatRelative, plural } from "@/services/sync/format";
import { hostOf, safeExternalUrl } from "@/services/sync/urls";

// ---- sources ----------------------------------------------------------------------------------

type AnySource = SyncSource | EntitySource;

/** Host without "www."; the raw value when it isn't a URL at all. */
export function sourceHost(url: string): string {
  return hostOf(url) ?? url;
}

function kindOf(source: AnySource): SourceKind {
  return SOURCE_KINDS.includes(source.kind) ? source.kind : sourceKindOf(source.url);
}

function present(text: string | null): string | null {
  const trimmed = text?.trim();

  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/** "Never read" / "Read 3 days ago" / "Read failed 2 h ago" (+ why), from the last read fields. */
export function sourceRead(source: Pick<AnySource, "lastReadAt" | "lastStatus" | "lastError">, now: number = Date.now()): SourceRead {
  const iso = source.lastReadAt;
  const exact = iso ? formatDateTime(iso) : null;

  if (source.lastStatus === "error") {
    return { tone: "error", text: iso ? `Read failed ${formatRelative(iso, now)}` : "Last read failed", iso, exact, error: present(source.lastError) ?? "No details." };
  }

  if (!iso) {
    return { tone: "never", text: "Never read", iso: null, exact: null, error: null };
  }

  return { tone: "ok", text: `Read ${formatRelative(iso, now)}`, iso, exact, error: null };
}

export function toSourceItem(source: AnySource, now: number = Date.now()): SourceItem {
  const host = sourceHost(source.url);
  const kind = kindOf(source);
  const label = present(source.label);

  return {
    id: source.id,
    title: label ?? host,
    label,
    host,
    href: safeExternalUrl(source.url),
    url: source.url,
    kind,
    kindLabel: SOURCE_KIND_LABELS[kind],
    enabled: "enabled" in source ? source.enabled : null,
    read: sourceRead(source, now),
  };
}

// ---- per-record runs --------------------------------------------------------------------------

/**
 * The newest run scoped to this record. Filters on `scope` as well as trusting the query, so an api
 * that ignores `?entityType&entityId` (and returns every run) never shows an unrelated run here.
 */
export function latestScopedRun(runs: SyncRun[], entityType: SyncEntityType, entityId: string): SyncRun | null {
  return runs.find((run) => run.scope?.entityType === entityType && run.scope.entityId === entityId) ?? null;
}

function countPhrase(count: number, noun: string, verb: string): string {
  return count === 0 ? `no ${noun}s ${verb}` : `${plural(count, noun)} ${verb}`;
}

/** "3 suggestions created, 1 image attached, no links created". */
export function runCountsText(run: SyncRun): string {
  const { stats } = run;

  return [countPhrase(stats.suggestionsCreated, "suggestion", "created"), countPhrase(stats.imagesAttached, "image", "attached"), countPhrase(stats.linksCreated, "link", "created")].join(", ");
}

const OUTCOMES: Record<Exclude<SyncRun["status"], "running">, string> = {
  succeeded: "Last sync succeeded",
  partial: "Last sync finished with problems",
  failed: "Last sync failed",
};

/** Live-region sentence. While running it carries no clock, so polling doesn't re-announce it. */
export function runSummary(run: SyncRun, singular: string): string {
  if (run.status === "running") {
    return `Syncing this ${singular}…`;
  }

  if (run.status === "failed") {
    return `${OUTCOMES.failed}.`;
  }

  return `${OUTCOMES[run.status]}: ${runCountsText(run)}.`;
}

function runCounts(run: SyncRun): RunStat[] {
  const { stats } = run;

  return [
    { label: "Suggestions created", value: String(stats.suggestionsCreated) },
    { label: "Images attached", value: String(stats.imagesAttached) },
    { label: "Links created", value: String(stats.linksCreated) },
    { label: "Claude cost", value: run.llmEnabled ? formatCost(stats.llmCostUsd) : "Skipped" },
  ];
}

export function toEntityRunView(run: SyncRun, singular: string): EntityRunView {
  const running = run.status === "running";
  const whenIso = running ? run.startedAt : (run.finishedAt ?? run.startedAt);

  return {
    id: run.id,
    href: `/sync/${encodeURIComponent(run.id)}`,
    status: run.status,
    statusLabel: RUN_STATUS_LABELS[run.status],
    running,
    when: `${running ? "Started" : "Finished"} ${formatDateTime(whenIso)}`,
    whenIso,
    summary: runSummary(run, singular),
    counts: runCounts(run),
    warnings: run.stats.warnings,
    error: run.status === "failed" ? (present(run.error) ?? "The run failed without details.") : null,
    llmSkipped: !run.llmEnabled,
  };
}
