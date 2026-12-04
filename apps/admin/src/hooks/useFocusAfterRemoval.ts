import { useEffect, useRef } from "react";

/**
 * When a row leaves the list (e.g. a confirmed remove) and focus went down with it, focus the
 * returned target (a heading with tabIndex={-1}) so keyboard users keep their place. Focus that is
 * still on something else is left alone.
 */
export function useFocusAfterRemoval<T extends HTMLElement>(ids: string[]) {
  const targetRef = useRef<T>(null);
  const key = ids.join("\n");
  const previous = useRef(key);

  useEffect(() => {
    const before = previous.current.length > 0 ? previous.current.split("\n") : [];
    previous.current = key;
    const current = new Set(key.length > 0 ? key.split("\n") : []);
    const removed = before.some((id) => !current.has(id));

    if (!removed) {
      return;
    }

    const active = document.activeElement;

    if (active && active !== document.body) {
      return;
    }

    targetRef.current?.focus();
  }, [key]);

  return targetRef;
}
