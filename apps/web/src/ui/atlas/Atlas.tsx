import Map, { type MapProps } from "./map/Map";
import Ruler from "./ruler/Ruler";
import Steps from "./steps/Steps";
import type { RulerBand } from "./ruler/Ruler";
import type { StepVM } from "./steps/step/Step";
import type { ScrubHandlers } from "@/hooks/useRulerScrub";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

export type AtlasViewProps = {
  locale: Locale;
  ruler: { bands: RulerBand[]; ticks: { year: number; x: number }[]; needle: number; playing: boolean; previewId: string | null; scrub: ScrubHandlers };
  map: Omit<MapProps, "locale">;
  steps: StepVM[];
  onBandClick: (id: string, clickDetail: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onOpenPerson: (id: string) => void;
};

export default function Atlas(p: AtlasViewProps) {
  return (
    <div>
      <Ruler {...p.ruler} locale={p.locale} onBandClick={p.onBandClick} onPrev={p.onPrev} onNext={p.onNext} onTogglePlay={p.onTogglePlay} />
      <div className="atlas">
        <Steps locale={p.locale} steps={p.steps} onOpenPerson={p.onOpenPerson} />
        <Map {...p.map} locale={p.locale} />
      </div>
    </div>
  );
}

Atlas.Empty = function Empty({ locale }: { locale: Locale }) {
  const m = getMessages(locale).atlasEmpty;
  return (
    <div className="page" style={{ paddingTop: 96 }}>
      <div className="eyebrow">{m.eyebrow}</div>
      <h1 className="disp" style={{ fontSize: 44, margin: "14px 0 10px" }}>{m.title}</h1>
      <p className="muted" style={{ maxWidth: 520, lineHeight: 1.6 }}>{m.body}</p>
    </div>
  );
};
