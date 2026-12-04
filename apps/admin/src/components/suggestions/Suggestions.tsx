"use client";

import { useEffect, useRef } from "react";
import type { SuggestionCard } from "@/types/sync";
import { useSuggestionDecisions } from "@/hooks/useSuggestionDecisions";
import SuggestionsView, { type Pagination } from "@/ui/suggestions/Suggestions";

type SuggestionsProps = {
  cards: SuggestionCard[];
  pagination: Pagination;
  filtered: boolean;
  clearHref: string;
};

/** Review queue: server-rendered cards with accept/reject wired to server actions. */
export default function Suggestions({ cards, pagination, filtered, clearHref }: SuggestionsProps) {
  const { pending, outcome, decide, dismiss } = useSuggestionDecisions();
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!outcome) {
      return;
    }

    noticeRef.current?.focus();
  }, [outcome]);

  if (cards.length === 0) {
    return <SuggestionsView.Empty filtered={filtered} clearHref={clearHref} firstHref={pagination.firstHref} outcome={outcome} onDismiss={dismiss} noticeRef={noticeRef} />;
  }

  return <SuggestionsView cards={cards} pending={pending} outcome={outcome} pagination={pagination} onDecide={decide} onDismiss={dismiss} noticeRef={noticeRef} />;
}
