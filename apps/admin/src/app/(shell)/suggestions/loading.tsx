import SuggestionsView from "@/ui/suggestions/Suggestions";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function ReviewQueueLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <SuggestionsView.Loading />
    </Page>
  );
}
