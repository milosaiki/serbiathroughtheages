import type { Metadata } from "next";
import Suggestions from "@/components/suggestions/Suggestions";
import SuggestionsView from "@/ui/suggestions/Suggestions";
import Filters from "@/ui/suggestions/filters/Filters";
import Page from "@/ui/page/Page";
import PageHeader from "@/ui/page/PageHeader";
import { load } from "@/services/api/load";
import { describeApiError } from "@/services/api/errors";
import { isUnavailable } from "@/services/sync/errors";
import { type RawSearchParams, hasFilters, parseSuggestionParams, queueHref } from "@/services/sync/params";
import { filterOptions } from "@/services/sync/present";
import { plural } from "@/services/sync/format";
import { UNAVAILABLE_MESSAGE, loadQueue } from "@/services/sync/views";

export const metadata: Metadata = { title: "Review queue" };

type QueuePageProps = { searchParams: Promise<RawSearchParams> };

const DESCRIPTION = "Suggestions from the Wikipedia sync. Nothing changes until you accept it.";

export default async function ReviewQueuePage({ searchParams }: QueuePageProps) {
  const filters = parseSuggestionParams(await searchParams);
  const loaded = await load(loadQueue(filters));
  const filtered = hasFilters(filters);
  const { cursor, ...withoutCursor } = filters;
  const firstHref = cursor ? queueHref(withoutCursor) : null;

  if (!loaded.ok) {
    return (
      <Page>
        <PageHeader eyebrow={{ label: "Wikipedia sync" }} title="Review queue" description={DESCRIPTION} />
        {isUnavailable(loaded.error) ? (
          <SuggestionsView.Unavailable message={UNAVAILABLE_MESSAGE} />
        ) : (
          <SuggestionsView.Error message={describeApiError(loaded.error)} retryHref={queueHref(filters)} />
        )}
      </Page>
    );
  }

  const { cards, nextCursor, pendingTotal, runs } = loaded.data;

  return (
    <Page>
      <PageHeader eyebrow={{ label: "Wikipedia sync" }} title="Review queue" description={`${plural(pendingTotal, "suggestion")} pending. ${DESCRIPTION}`} />
      {/* Keyed by the filters so the uncontrolled selects reset when the URL changes (e.g. "Clear"). */}
      <Filters key={queueHref(withoutCursor)} filters={filters} options={filterOptions(runs)} clearHref="/suggestions" filtered={filtered} />
      <Suggestions
        cards={cards}
        pagination={{ nextHref: nextCursor ? queueHref({ ...withoutCursor, cursor: nextCursor }) : null, firstHref }}
        filtered={filtered}
        clearHref="/suggestions"
      />
    </Page>
  );
}
