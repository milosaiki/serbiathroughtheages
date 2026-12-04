import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";

/**
 * Inline two-step confirm: `start` reveals confirm/cancel and focuses Cancel; Escape or Cancel backs
 * out and returns focus to the start button. Escape is ignored while the action is pending.
 */
export function useTwoStepConfirm(pending: boolean) {
  const [confirming, setConfirming] = useState(false);
  const startRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (confirming) {
      cancelRef.current?.focus();
      return;
    }

    if (returnFocus.current) {
      returnFocus.current = false;
      startRef.current?.focus();
    }
  }, [confirming]);

  function start() {
    setConfirming(true);
  }

  function cancel() {
    returnFocus.current = true;
    setConfirming(false);
  }

  /** Closes without moving focus, e.g. after the confirmed action succeeded and the start button is gone. */
  const close = useCallback(() => setConfirming(false), []);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || !confirming || pending) {
      return;
    }

    event.preventDefault();
    cancel();
  }

  return { confirming, start, cancel, close, onKeyDown, startRef, cancelRef };
}
