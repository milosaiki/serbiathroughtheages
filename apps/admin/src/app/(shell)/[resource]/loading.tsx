import ResourcesView from "@/ui/resources/Resources";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function ResourceListLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <ResourcesView.Loading />
    </Page>
  );
}
