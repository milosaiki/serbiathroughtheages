"use client";

import { useDragScroll } from "@/hooks/useDragScroll";

/** Mounted once in the root layout: every `.hscroll` row can be dragged sideways with the mouse. */
export default function DragScroll() {
  useDragScroll();
  return null;
}
