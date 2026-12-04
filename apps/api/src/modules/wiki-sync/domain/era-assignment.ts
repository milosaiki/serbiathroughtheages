// Which era an extracted event belongs to.

export type EraSpan = {
  readonly id: string;
  readonly startYear: number;
  readonly endYear: number;
};

/** First 3–4 digit number in a year label: "1389", "c. 1190", "1371–1389" all give the first year. */
export function parseEventYear(label: string): number | null {
  const match = /(?<!\d)(\d{3,4})(?!\d)/.exec(label);
  return match ? Number(match[1]) : null;
}

/**
 * The era whose [startYear, endYear] contains `year`. Adjacent eras share their boundary year
 * (Raška ends 1217, the Kingdom starts 1217); the later era wins, since a boundary event opens it.
 */
export function eraForYear(
  eras: readonly EraSpan[],
  year: number,
): string | null {
  const containing = eras.filter(
    (era) => era.startYear <= year && year <= era.endYear,
  );
  if (containing.length === 0) {
    return null;
  }
  return containing.reduce((best, era) =>
    era.startYear > best.startYear ? era : best,
  ).id;
}
