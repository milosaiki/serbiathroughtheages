import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Resource from "@/components/resources/resource/Resource";
import ResourceView from "@/ui/resources/resource/Resource";
import DraftBanner from "@/ui/suggestions/draftBanner/DraftBanner";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { RESOURCE_META, isResource, listHref, newHref } from "@/services/resources/meta";
import { loadFormView } from "@/services/resources/views";
import { type NewFormDraft, loadNewFormDraft } from "@/services/sync/views";

type NewPageProps = {
  params: Promise<{ resource: string }>;
  searchParams: Promise<{ fromSuggestion?: string | string[] }>;
};

export async function generateMetadata({ params }: NewPageProps): Promise<Metadata> {
  const { resource } = await params;

  return { title: isResource(resource) ? `New ${RESOURCE_META[resource].singular}` : "Not found" };
}

function DraftNotice({ draft }: { draft: NewFormDraft }) {
  switch (draft.kind) {
    case "draft":
      return <DraftBanner card={draft.card} />;
    case "gone":
      return <DraftBanner.Gone />;
    case "error":
      return <DraftBanner.Error message={draft.message} />;
    case "none":
      return null;
  }
}

export default async function NewResourcePage({ params, searchParams }: NewPageProps) {
  const { resource } = await params;

  if (!isResource(resource)) {
    notFound();
  }

  const meta = RESOURCE_META[resource];
  const { fromSuggestion } = await searchParams;
  const [loaded, draft] = await Promise.all([load(loadFormView(resource, null)), loadNewFormDraft(resource, fromSuggestion)]);
  const drafted = draft.kind === "draft" ? draft : null;

  return (
    <Page>
      <PageHeader eyebrow={{ label: meta.label, href: listHref(resource) }} title={`New ${meta.singular}`} />
      <DraftNotice draft={draft} />
      {loaded.ok ? (
        <Resource
          model={drafted ? drafted.model : loaded.data.model}
          options={loaded.data.options}
          id={null}
          singular={meta.singular}
          listHref={listHref(resource)}
          publicUrl={null}
          initialNotice={null}
          fromSuggestion={drafted ? drafted.suggestionId : null}
        />
      ) : (
        <ResourceView.Error message={describeApiError(loaded.error)} retryHref={newHref(resource)} listHref={listHref(resource)} />
      )}
    </Page>
  );
}
