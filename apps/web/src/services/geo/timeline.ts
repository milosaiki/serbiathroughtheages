import type { Era } from "@/types/history";

const MIN_WEIGHT = 26;

export function eraWeights(eras: Era[]): number[] {
  return eras.map((e) => Math.max(e.endYear - e.startYear, MIN_WEIGHT));
}

export function yearToPercent(eras: Era[], year: number): number {
  const weights = eraWeights(eras);
  const sum = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < eras.length; i++) {
    const e = eras[i];
    const isLast = i === eras.length - 1;
    if (year < e.endYear || isLast) {
      const f = Math.max(0, Math.min(1, (year - e.startYear) / (e.endYear - e.startYear || 1)));
      return ((acc + f * weights[i]) / sum) * 100;
    }
    acc += weights[i];
  }
  return 100;
}

export function centuryTicks(eras: Era[]): { year: number; x: number }[] {
  return [1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000].map((year) => ({ year, x: yearToPercent(eras, year) }));
}
