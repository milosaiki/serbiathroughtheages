import { useEffect } from "react";

// Commons images are rendered by stateless ui, often from Server Components, so they can't carry
// an onError handler. Instead every image sits in a `[data-media]` wrapper next to its fallback,
// and this one document-level listener flags the wrapper when its image fails (or clears the flag
// when a new image loads). CSS then hides the image and its credit and reveals the fallback.

const SCOPE = "[data-media]";
const FAILED = "data-media-failed";

function scopeOf(target: EventTarget | null): Element | null {
  if (!(target instanceof HTMLImageElement) || !target.classList.contains("media-img")) {
    return null;
  }
  return target.closest(SCOPE);
}

function onError(event: Event) {
  scopeOf(event.target)?.setAttribute(FAILED, "");
}

function onLoad(event: Event) {
  scopeOf(event.target)?.removeAttribute(FAILED);
}

/** Images that already failed before hydration (the listener wasn't attached yet). */
function flagBrokenImages() {
  document.querySelectorAll<HTMLImageElement>(`${SCOPE} img.media-img`).forEach((img) => {
    if (img.complete && img.naturalWidth === 0) {
      img.closest(SCOPE)?.setAttribute(FAILED, "");
    }
  });
}

export function useMediaFallback() {
  useEffect(() => {
    // error/load don't bubble: listen in the capture phase.
    document.addEventListener("error", onError, true);
    document.addEventListener("load", onLoad, true);
    flagBrokenImages();
    return () => {
      document.removeEventListener("error", onError, true);
      document.removeEventListener("load", onLoad, true);
    };
  }, []);
}
