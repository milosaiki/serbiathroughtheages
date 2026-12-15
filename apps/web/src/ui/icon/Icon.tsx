export type IconName = "close" | "arrow-left" | "arrow-right" | "rotate" | "plus" | "minus" | "fit";

type IconProps = { name: IconName; size?: number };

const PATHS: Record<IconName, string> = {
  close: "m6 6 12 12M18 6 6 18",
  "arrow-left": "M19 12H5m6-6-6 6 6 6",
  "arrow-right": "M5 12h14m-6-6 6 6-6 6",
  rotate: "M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
};

/** Interface glyphs, drawn in the same square-capped stroke as the map markers. Always decorative: the control carries the name. */
export default function Icon({ name, size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
