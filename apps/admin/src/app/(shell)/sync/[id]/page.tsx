import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LiveRefresh from "@/components/sync/liveRefresh/LiveRefresh";
import RunView from "@/ui/sync/run/Run";
import RunsView from "@/ui/sync/Runs";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { getRun } from "@/services/sync/api";
import { isRunId } from "@/services/sync/params";
import { toRunRow } from "@/services/sync/present";

export const metadata: Metadata = { title: "Sync run" };

type RunPageProps = { params: Promise<{ id: string }> };

export default async function SyncRunPage({ params }: RunPageProps) {
  const { id } = await params;

  if (!isRunId(id)) {
    notFound();
  }

  const loaded = await load(getRun(id));

  if (!loaded.ok && loaded.error.status === 404) {
    notFound();
  }

  if (!loaded.ok) {
    return (
      <Page>
        <PageHeader eyebrow={{ label: "Sync runs", href: "/sync" }} title="Sync run" />
        <RunsView.Error message={describeApiError(loaded.error)} retryHref={`/sync/${id}`} />
      </Page>
    );
  }

  const run = toRunRow(loaded.data);

  return (
    <Page>
      <PageHeader eyebrow={{ label: "Sync runs", href: "/sync" }} title={`Run of ${run.startedAt}`} />
      <RunView run={run} live={<LiveRefresh active={loaded.data.status === "running"} />} />
    </Page>
  );
}
