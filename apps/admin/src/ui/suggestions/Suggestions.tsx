import type { Ref } from "react";
import Link from "next/link";
import type { Decision, DecisionOutcome, SuggestionCard } from "@/types/sync";
import Notice from "@/ui/form/Notice";
import Suggestion from "@/ui/suggestions/suggestion/Suggestion";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/suggestions/Suggestions.module.css";

type PendingDecision = { id: string; decision: Decision };

export type Pagination = { nextHref: string | null; firstHref: string | null };

type DecisionNoticeProps = { outcome: DecisionOutcome | null; onDismiss: () => void; noticeRef: Ref<HTMLDivElement> };

/** Result of the last accept/reject. Focused when it changes, because the decided card leaves the list. */
function DecisionNotice({ outcome, onDismiss, noticeRef }: DecisionNoticeProps) {
  if (!outcome) {
    return null;
  }

  return (
    <div ref={noticeRef} tabIndex={-1} className={styles.notice} data-tone={outcome.ok ? "success" : "error"} role={outcome.ok ? "status" : "alert"}>
      <span className={styles.noticeText}>{outcome.message}</span>
      {outcome.entityHref ? (
        <Link href={outcome.entityHref} className={controls.button}>
          Open the record
        </Link>
      ) : null}
      <button type="button" className={`${controls.button} ${controls.ghost}`} onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

function Pager({ pagination }: { pagination: Pagination }) {
  if (!pagination.nextHref && !pagination.firstHref) {
    return null;
  }

  return (
    <nav className={styles.pager} aria-label="Queue pages">
      {pagination.firstHref ? (
        <Link href={pagination.firstHref} className={`${controls.button} ${controls.ghost}`}>
          Back to the first page
        </Link>
      ) : (
        <span />
      )}
      {pagination.nextHref ? (
        <Link href={pagination.nextHref} className={controls.button}>
          Next page
        </Link>
      ) : null}
    </nav>
  );
}

type SuggestionsProps = {
  cards: SuggestionCard[];
  pending: PendingDecision | null;
  outcome: DecisionOutcome | null;
  pagination: Pagination;
  onDecide: (id: string, decision: Decision) => void;
  onDismiss: () => void;
  noticeRef: Ref<HTMLDivElement>;
};

export default function Suggestions({ cards, pending, outcome, pagination, onDecide, onDismiss, noticeRef }: SuggestionsProps) {
  return (
    <div className={styles.queue}>
      <DecisionNotice outcome={outcome} onDismiss={onDismiss} noticeRef={noticeRef} />
      <ul className={styles.list}>
        {cards.map((card) => (
          <li key={card.id}>
            <Suggestion
              card={card}
              pending={pending?.id === card.id ? pending.decision : null}
              disabled={pending !== null && pending.id !== card.id}
              onDecide={(decision) => onDecide(card.id, decision)}
            />
          </li>
        ))}
      </ul>
      <Pager pagination={pagination} />
    </div>
  );
}

type EmptyProps = {
  filtered: boolean;
  clearHref: string;
  firstHref: string | null;
  outcome: DecisionOutcome | null;
  onDismiss: () => void;
  noticeRef: Ref<HTMLDivElement>;
};

Suggestions.Empty = function SuggestionsEmpty({ filtered, clearHref, firstHref, outcome, onDismiss, noticeRef }: EmptyProps) {
  return (
    <div className={styles.queue}>
      <DecisionNotice outcome={outcome} onDismiss={onDismiss} noticeRef={noticeRef} />
      <div className={styles.empty}>
        <h2 className={styles.emptyTitle}>{filtered ? "No suggestions match these filters" : "Nothing to review"}</h2>
        <p>{filtered ? "Try another status or kind, or clear the filters." : "Every suggestion has been decided. New ones arrive with the next sync run."}</p>
        <div className={styles.buttons}>
          {firstHref ? (
            <Link href={firstHref} className={controls.button}>
              Back to the first page
            </Link>
          ) : null}
          {filtered ? (
            <Link href={clearHref} className={controls.button}>
              Clear filters
            </Link>
          ) : (
            <Link href="/sync" className={controls.button}>
              Go to sync runs
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

Suggestions.Loading = function SuggestionsLoading() {
  return (
    <div className={styles.queue} aria-busy="true" aria-label="Loading suggestions">
      <span className={`${styles.skeleton} ${styles.skeletonFilters}`} />
      {Array.from({ length: 3 }, (_, index) => (
        <span key={index} className={`${styles.skeleton} ${styles.skeletonCard}`} />
      ))}
    </div>
  );
};

Suggestions.Error = function SuggestionsError({ message, retryHref }: { message: string; retryHref: string }) {
  return (
    <Notice
      tone="error"
      title="Couldn't load the review queue."
      actions={
        <a href={retryHref} className={controls.button}>
          Try again
        </a>
      }
    >
      {message}
    </Notice>
  );
};

Suggestions.Unavailable = function SuggestionsUnavailable({ message }: { message: string }) {
  return (
    <Notice tone="info" title="Not available yet.">
      {message}
    </Notice>
  );
};
