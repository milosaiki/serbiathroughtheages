import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Resources from "@/components/resources/Resources";
import ResourcesView from "@/ui/resources/Resources";
import Notice from "@/ui/form/Notice";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { RESOURCE_META, isResource, listHref, newHref } from "@/services/resources/meta";
import { loadListView } from "@/services/resources/views";

type ListPageProps = {
  params: Promise<{ resource: string }>;
  searchParams: Promise<{ deleted?: string | string[] }>;
};

export async function generateMetadata({ params }: ListPageProps): Promise<Metadata> {
  const { resource } = await params;

  return { title: isResource(resource) ? RESOURCE_META[resource].label : "Not found" };
}

export default async function ResourceListPage({ params, searchParams }: ListPageProps) {
  const { resource } = await params;

  if (!isResource(resource)) {
    notFound();
  }

  const { deleted } = await searchParams;
  const meta = RESOURCE_META[resource];
  const loaded = await load(loadListView(resource));

  return (
    <Page>
      <PageHeader title={meta.label} description={meta.description} action={{ href: newHref(resource), label: `New ${meta.singular}` }} />
      {typeof deleted === "string" ? <Notice tone="success" title="Deleted.">{`“${deleted}” was removed.`}</Notice> : null}
      {loaded.ok ? (
        <Resources view={loaded.data} label={meta.label} singular={meta.singular} newHref={newHref(resource)} />
      ) : (
        <ResourcesView.Error label={meta.label} message={describeApiError(loaded.error)} retryHref={listHref(resource)} />
      )}
    </Page>
  );
}
