import type { Metadata } from "next";
import Sources from "@/components/sources/Sources";
import SourcesView from "@/ui/sources/Sources";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { isUnavailable } from "@/services/sync/errors";
import { toSourceItem } from "@/services/sync/sourcePresent";
import { listSyncSources } from "@/services/sync/sources";

export const metadata: Metadata = { title: "Sources" };

const DESCRIPTION = "The monthly sync reads every enabled page here, in order: Wikipedia articles for links, images and text, other websites for text only.";

function Header() {
  return <PageHeader eyebrow={{ label: "Wikipedia sync" }} title="Sources" description={DESCRIPTION} action={{ href: "/sync", label: "Sync runs" }} />;
}

export default async function SourcesPage() {
  const loaded = await load(listSyncSources());

  if (!loaded.ok) {
    return (
      <Page>
        <Header />
        {isUnavailable(loaded.error) ? <SourcesView.Unavailable /> : <SourcesView.Error message={describeApiError(loaded.error)} retryHref="/sources" />}
      </Page>
    );
  }

  const now = Date.now();

  return (
    <Page>
      <Header />
      <Sources rows={loaded.data.map((source) => toSourceItem(source, now))} />
    </Page>
  );
}
