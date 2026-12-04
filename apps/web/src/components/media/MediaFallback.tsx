"use client";

import { useMediaFallback } from "@/hooks/useMediaFallback";

/** Mounted once in the root layout: swaps a Commons image that fails to load for its drawn fallback. */
export default function MediaFallback() {
  useMediaFallback();
  return null;
}
