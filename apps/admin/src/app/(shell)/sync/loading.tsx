import RunsView from "@/ui/sync/Runs";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function SyncRunsLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <RunsView.Loading />
    </Page>
  );
}
