import DashboardView from "@/ui/dashboard/Dashboard";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";

export default function DashboardLoading() {
  return (
    <Page>
      <PageHeader.Loading />
      <DashboardView.Loading />
    </Page>
  );
}
