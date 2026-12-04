import RunView from "@/ui/sync/run/Run";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function SyncRunLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <RunView.Loading />
    </Page>
  );
}
