import type { Metadata } from "next";
import LiveRefresh from "@/components/sync/liveRefresh/LiveRefresh";
import SyncNow from "@/components/sync/syncNow/SyncNow";
import RunsView from "@/ui/sync/Runs";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { listRuns } from "@/services/sync/api";
import { isUnavailable } from "@/services/sync/errors";
import { toRunRow } from "@/services/sync/present";
import { UNAVAILABLE_MESSAGE, isRunning } from "@/services/sync/views";

export const metadata: Metadata = { title: "Sync runs" };

const DESCRIPTION = "Links, images and suggestions from Wikipedia, Wikidata and Commons. Curated content only changes when you accept a suggestion.";

function Header() {
  return <PageHeader eyebrow={{ label: "Wikipedia sync" }} title="Sync runs" description={DESCRIPTION} action={{ href: "/suggestions", label: "Review queue" }} />;
}

export default async function SyncRunsPage() {
  const loaded = await load(listRuns());

  if (!loaded.ok) {
    return (
      <Page>
        <Header />
        {isUnavailable(loaded.error) ? <RunsView.Unavailable message={UNAVAILABLE_MESSAGE} /> : <RunsView.Error message={describeApiError(loaded.error)} retryHref="/sync" />}
      </Page>
    );
  }

  const running = isRunning(loaded.data);
  const now = Date.now();

  return (
    <Page>
      <Header />
      {loaded.data.length === 0 ? (
        <RunsView.Empty action={<SyncNow running={false} />} />
      ) : (
        <RunsView rows={loaded.data.map((run) => toRunRow(run, now))} action={<SyncNow running={running} />} live={<LiveRefresh active={running} />} />
      )}
    </Page>
  );
}
