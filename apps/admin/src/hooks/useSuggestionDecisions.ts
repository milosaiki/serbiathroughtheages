import { useCallback, useState, useTransition } from "react";
import type { Decision, DecisionOutcome } from "@/types/sync";
import { decideSuggestionAction } from "@/services/actions/sync";

export type PendingDecision = { id: string; decision: Decision };

/**
 * Accept/reject from the review queue. One decision runs at a time; the server action refreshes the
 * route, so the decided card leaves the list and `outcome` carries the message for the notice.
 */
export function useSuggestionDecisions() {
  const [isPending, startTransition] = useTransition();
  const [active, setActive] = useState<PendingDecision | null>(null);
  const [outcome, setOutcome] = useState<DecisionOutcome | null>(null);

  const decide = useCallback((id: string, decision: Decision) => {
    setActive({ id, decision });
    setOutcome(null);

    startTransition(async () => {
      const result = await decideSuggestionAction(id, decision);

      startTransition(() => {
        setOutcome(result);
        setActive(null);
      });
    });
  }, []);

  const dismiss = useCallback(() => setOutcome(null), []);

  return { pending: isPending ? active : null, outcome, decide, dismiss };
}
