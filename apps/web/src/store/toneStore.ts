import { create } from "zustand";
import type { PeriodTone } from "@/types/history";

/** The palette in use, plus the era it belongs to (null off the atlas and battle pages) for the header badge. */
type ToneState = { tone: PeriodTone; eraId: string | null; setTone: (tone: PeriodTone, eraId: string | null) => void };

export const useToneStore = create<ToneState>((set) => ({
  tone: "medieval",
  eraId: null,
  setTone: (tone, eraId) => set({ tone, eraId }),
}));
