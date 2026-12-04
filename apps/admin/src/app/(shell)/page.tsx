import SyncNow from "@/components/sync/syncNow/SyncNow";
import DashboardView from "@/ui/dashboard/Dashboard";
import SyncCard from "@/ui/dashboard/syncCard/SyncCard";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { loadDashboard } from "@/services/resources/views";
import { publicSiteUrl } from "@/services/resources/publicUrl";
import { toRunRow } from "@/services/sync/present";
import { loadSyncSummary } from "@/services/sync/views";

export default async function DashboardPage() {
  const [cards, sync] = await Promise.all([loadDashboard(), loadSyncSummary()]);
  const unreachable = cards.every((card) => card.count === null);

  return (
    <Page>
      <PageHeader title="Dashboard" description="Everything the public atlas shows, by table." />
      {unreachable ? <DashboardView.Error retryHref="/" /> : <DashboardView cards={cards} publicSiteUrl={publicSiteUrl()} />}
      {sync.available ? (
        <SyncCard
          lastRun={sync.lastRun ? toRunRow(sync.lastRun) : null}
          pendingTotal={sync.pendingTotal}
          action={<SyncNow running={sync.lastRun?.status === "running"} />}
        />
      ) : unreachable ? null : (
        <SyncCard.Unavailable message={sync.message} />
      )}
    </Page>
  );
}
