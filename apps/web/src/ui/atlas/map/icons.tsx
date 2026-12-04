import type { PlaceKind } from "@/types/history";

const PATHS: Record<PlaceKind | "crown", string> = {
  monastery: "M12 2v4M10 4h4M7 11a5 5 0 0 1 10 0M5 11h14M6 11v9h12v-9M10 20v-4a2 2 0 0 1 4 0v4",
  fortress: "M5 21V8h2v2h2V8h2v2h2V8h2v2h2V8h2v13M5 21h14M10 21v-4h4v4",
  mine: "M14 4c3 1 5 3 6 6M14 4 4 20M14 4l-3 1M20 10l-1 3",
  site: "M6 21V3M6 4h11l-2 4 2 4H6",
  city: "M4 21h16M6 21V10M10 21V10M14 21V10M18 21V10M3 10h18L12 4z",
  memorial: "M12 2c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 1-4 3-7zM9 14h6l1 7H8z",
  crown: "M3 18h18M4 16 3 7l5 4 4-7 4 7 5-4-1 9z",
};

export function PlaceIcon({ kind, size = 14 }: { kind: PlaceKind | "crown"; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[kind]} />
    </svg>
  );
}
