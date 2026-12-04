import type { SyncEntityType } from "@srb/contracts";
import WikiPanelView from "@/ui/wiki/WikiPanel";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { loadEntitySync, loadWikiPanel } from "@/services/sync/views";

type WikiPanelProps = { entityType: SyncEntityType; entityId: string; singular: string };

/**
 * Async Server Component: loads the entity's link, other sources, latest per-record run, images and
 * pending suggestions and renders the "Sources & sync" panel. Render it inside <Suspense> so the
 * edit form never waits on it. Never crashes the page: missing endpoints show "unavailable", other
 * failures an inline error (the sources part fails on its own without hiding the rest).
 */
export default async function WikiPanel({ entityType, entityId, singular }: WikiPanelProps) {
  const [loaded, sync] = await Promise.all([load(loadWikiPanel(entityType, entityId)), loadEntitySync(entityType, entityId, singular)]);

  if (!loaded.ok) {
    return <WikiPanelView.Error message={describeApiError(loaded.error)} />;
  }

  if (!loaded.data.available) {
    return <WikiPanelView.Unavailable />;
  }

  const { link, images, pending, morePending, queueHref } = loaded.data;

  return (
    <WikiPanelView
      entityType={entityType}
      entityId={entityId}
      singular={singular}
      link={link}
      sync={sync}
      images={images}
      pending={pending}
      morePending={morePending}
      queueHref={queueHref}
    />
  );
}
