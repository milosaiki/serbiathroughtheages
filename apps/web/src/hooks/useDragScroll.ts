import { useEffect } from "react";

// `.hscroll` rows are rendered by stateless ui (often Server Components), so one document-level
// listener gives every row mouse drag-to-scroll. Touch and trackpads already scroll natively.

const ROW = ".hscroll";
const DRAGGING = "data-dragging";
/** Pixels of travel before a press becomes a drag, so a plain click still follows the link. */
const SLOP = 5;

function swallowClick(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType !== "mouse" || event.button !== 0 || !(event.target instanceof Element)) {
    return;
  }
  const row = event.target.closest<HTMLElement>(ROW);
  if (!row || row.scrollWidth <= row.clientWidth) {
    return;
  }
  const startX = event.clientX;
  const startLeft = row.scrollLeft;
  let dragged = false;

  const onMove = (move: PointerEvent) => {
    const dx = move.clientX - startX;
    if (!dragged && Math.abs(dx) < SLOP) {
      return;
    }
    dragged = true;
    row.setAttribute(DRAGGING, "");
    row.scrollLeft = startLeft - dx;
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    row.removeAttribute(DRAGGING);
    if (!dragged) {
      return;
    }
    // The click that ends a drag must not open the chip under the cursor. It fires in this same
    // task, so drop the guard on the next one in case no click comes (released off the row).
    window.addEventListener("click", swallowClick, true);
    setTimeout(() => window.removeEventListener("click", swallowClick, true), 0);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
}

/** Links are natively draggable; inside a row that would hijack the drag. */
function onDragStart(event: DragEvent) {
  if (event.target instanceof Element && event.target.closest(ROW)) {
    event.preventDefault();
  }
}

export function useDragScroll() {
  useEffect(() => {
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("dragstart", onDragStart);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("dragstart", onDragStart);
    };
  }, []);
}
