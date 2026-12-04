import type { PeriodTone } from "@/types/history";

export type EmblemKind = "nemanjic-eagle" | "serbian-cross" | "principality-shield" | "kingdom-eagle" | "royal-eagle" | "socialist-star" | "federal-eagle" | "republic-eagle";

/** The realm name of each tone is an interface string: `Messages["realms"]`. */
export type ToneInfo = { emblem: EmblemKind };

export const TONES: Record<PeriodTone, ToneInfo> = {
  medieval: { emblem: "nemanjic-eagle" },
  ottoman: { emblem: "serbian-cross" },
  principality: { emblem: "principality-shield" },
  "great-war": { emblem: "kingdom-eagle" },
  "royal-yugoslav": { emblem: "royal-eagle" },
  socialist: { emblem: "socialist-star" },
  federal: { emblem: "federal-eagle" },
  republic: { emblem: "republic-eagle" },
};

const DYNASTY_TONE: Record<string, PeriodTone> = { nemanjic: "medieval", lazarevic: "medieval", karadjordjevic: "principality", obrenovic: "principality" };

export function toneForDynasty(id: string): PeriodTone {
  return DYNASTY_TONE[id] ?? "medieval";
}
