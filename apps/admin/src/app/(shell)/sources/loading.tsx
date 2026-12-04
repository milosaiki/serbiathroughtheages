import SourcesView from "@/ui/sources/Sources";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function SourcesLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <SourcesView.Loading />
    </Page>
  );
}
