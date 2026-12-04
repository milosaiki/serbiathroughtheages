import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

function subscribe(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);

  return () => document.removeEventListener("visibilitychange", onChange);
}

function isVisible(): boolean {
  return document.visibilityState === "visible";
}

function visibleOnServer(): boolean {
  return true;
}

/**
 * Re-renders the current route (router.refresh) every `intervalMs` while `active` is true.
 * Pauses while the tab is hidden and stops as soon as the server renders `active` false.
 */
export function useLiveRefresh(active: boolean, intervalMs: number): { live: boolean } {
  const router = useRouter();
  const visible = useSyncExternalStore(subscribe, isVisible, visibleOnServer);
  const live = active && visible;

  useEffect(() => {
    if (!live) {
      return;
    }

    const timer = window.setInterval(() => router.refresh(), intervalMs);

    return () => window.clearInterval(timer);
  }, [live, intervalMs, router]);

  return { live };
}
