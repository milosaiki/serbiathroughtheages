export type Box = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };
export type PopoverSide = "top" | "bottom";
export type PopoverPlacement = { x: number; y: number; side: PopoverSide; caret: number; visible: boolean };

const GAP = 10;
const EDGE = 12;
const CARET_INSET = 16;

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

function chooseSide(anchor: Box, popup: Size, bounds: Size): PopoverSide {
  const above = anchor.top - GAP - EDGE;
  const below = bounds.height - (anchor.top + anchor.height) - GAP - EDGE;
  if (above >= popup.height || above >= below) {
    return "top";
  }
  return "bottom";
}

function isInside(anchor: Box, bounds: Size): boolean {
  const cx = anchor.left + anchor.width / 2;
  const cy = anchor.top + anchor.height / 2;
  return cx >= 0 && cx <= bounds.width && cy >= 0 && cy <= bounds.height;
}

/** Places a popup above its anchor (or below when there is no room), kept inside the bounds. */
export function placePopover(anchor: Box, popup: Size, bounds: Size): PopoverPlacement {
  const side = chooseSide(anchor, popup, bounds);
  const cx = anchor.left + anchor.width / 2;
  const x = clamp(cx - popup.width / 2, EDGE, bounds.width - popup.width - EDGE);
  const wanted = side === "top" ? anchor.top - GAP - popup.height : anchor.top + anchor.height + GAP;
  const y = clamp(wanted, EDGE, bounds.height - popup.height - EDGE);
  const caret = clamp(cx - x, CARET_INSET, popup.width - CARET_INSET);
  return { x, y, side, caret, visible: isInside(anchor, bounds) };
}
