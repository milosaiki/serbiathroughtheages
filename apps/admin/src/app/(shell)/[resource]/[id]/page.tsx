import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Resource from "@/components/resources/resource/Resource";
import DeleteResource from "@/components/resources/resource/deleteResource/DeleteResource";
import WikiPanel from "@/components/wiki/WikiPanel";
import WikiPanelView from "@/ui/wiki/WikiPanel";
import ResourceView from "@/ui/resources/resource/Resource";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { RESOURCE_META, editHref, isResource, listHref } from "@/services/resources/meta";
import { publicUrlFor } from "@/services/resources/publicUrl";
import { loadFormView } from "@/services/resources/views";
import { isSyncEntityType } from "@/services/sync/entities";

type EditPageProps = {
  params: Promise<{ resource: string; id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
};

export async function generateMetadata({ params }: EditPageProps): Promise<Metadata> {
  const { resource } = await params;

  return { title: isResource(resource) ? `Edit ${RESOURCE_META[resource].singular}` : "Not found" };
}

export default async function EditResourcePage({ params, searchParams }: EditPageProps) {
  const { resource, id } = await params;

  if (!isResource(resource)) {
    notFound();
  }

  const meta = RESOURCE_META[resource];
  const [loaded, { saved }] = await Promise.all([load(loadFormView(resource, id)), searchParams]);

  if (!loaded.ok && loaded.error.status === 404) {
    notFound();
  }

  if (!loaded.ok) {
    return (
      <Page>
        <PageHeader eyebrow={{ label: meta.label, href: listHref(resource) }} title={`Edit ${meta.singular}`} />
        <ResourceView.Error message={describeApiError(loaded.error)} retryHref={editHref(resource, id)} listHref={listHref(resource)} />
      </Page>
    );
  }

  const label = loaded.data.label ?? id;
  const publicUrl = publicUrlFor(resource, id);

  return (
    <Page>
      <PageHeader eyebrow={{ label: meta.label, href: listHref(resource) }} title={label} external={publicUrl ? { href: publicUrl, label: "View on site" } : undefined} />
      <Resource
        model={loaded.data.model}
        options={loaded.data.options}
        id={id}
        singular={meta.singular}
        listHref={listHref(resource)}
        publicUrl={publicUrl}
        initialNotice={saved === "created" ? "Created." : null}
      />
      {isSyncEntityType(resource) ? (
        <Suspense fallback={<WikiPanelView.Loading />}>
          <WikiPanel entityType={resource} entityId={id} singular={meta.singular} />
        </Suspense>
      ) : null}
      <DeleteResource resource={resource} id={id} label={label} singular={meta.singular} />
    </Page>
  );
}
