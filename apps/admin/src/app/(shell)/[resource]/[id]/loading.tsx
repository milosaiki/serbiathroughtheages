import ResourceView from "@/ui/resources/resource/Resource";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function EditResourceLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <ResourceView.Loading />
    </Page>
  );
}
