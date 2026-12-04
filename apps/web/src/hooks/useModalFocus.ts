"use client";

import { useEffect, useRef, type RefObject } from "react";

const LOCK_CLASS = "modal-open";

/** Page-level siblings of the dialog: everything the dialog must make inert. Custom elements (Next's route announcer, dev overlay) are left alone. */
function backgroundOf(panel: HTMLElement): HTMLElement[] {
  return Array.from(document.body.children).filter((el): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.contains(panel)) {
      return false;
    }
    return el.tagName !== "SCRIPT" && !el.tagName.includes("-");
  });
}

function activeElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

const TABBABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Tab from the last control wraps to the first (and Shift+Tab the reverse), so focus never leaves the dialog. */
function wrapTab(panel: HTMLElement, e: KeyboardEvent) {
  if (e.key !== "Tab") {
    return;
  }
  const tabbable = Array.from(panel.querySelectorAll<HTMLElement>(TABBABLE));
  if (tabbable.length === 0) {
    return;
  }
  const first = tabbable[0];
  const last = tabbable[tabbable.length - 1];
  const current = document.activeElement;
  if (e.shiftKey && (current === first || current === panel)) {
    e.preventDefault();
    last.focus();
    return;
  }
  if (!e.shiftKey && current === last) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * Makes a dialog modal in fact: focus moves into it, the page behind turns inert and stops scrolling,
 * and focus returns to the trigger on close. `focusKey` re-focuses the panel when its content swaps.
 */
export function useModalFocus(open: boolean, focusKey: string | undefined, panelRef: RefObject<HTMLElement | null>) {
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) {
      return;
    }
    returnTo.current = activeElement();
    const background = backgroundOf(panel);
    background.forEach((el) => {
      el.inert = true;
    });
    document.documentElement.classList.add(LOCK_CLASS);
    const onKey = (e: KeyboardEvent) => wrapTab(panel, e);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      background.forEach((el) => {
        el.inert = false;
      });
      document.documentElement.classList.remove(LOCK_CLASS);
      if (returnTo.current?.isConnected) {
        returnTo.current.focus({ preventScroll: true });
      }
    };
  }, [open, panelRef]);

  useEffect(() => {
    if (!open) {
      return;
    }
    panelRef.current?.focus({ preventScroll: true });
  }, [open, focusKey, panelRef]);
}
