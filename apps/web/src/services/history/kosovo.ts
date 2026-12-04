import type { Messages } from "@/services/i18n/messages";

const DECLARATION_YEAR = 2008;

/** The caption for the dashed Kosovo layer, as its status stood in the given year. */
export function kosovoNote(year: number, m: Messages["map"]): string {
  if (year >= DECLARATION_YEAR) {
    return m.kosovoDeclared;
  }
  return m.kosovoUnderUn;
}
