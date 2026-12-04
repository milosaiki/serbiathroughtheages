import * as motion from "motion/react-client";
import Icon from "@/ui/icon/Icon";
import type { ScrubHandlers } from "@/hooks/useRulerScrub";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

export type RulerBand = { id: string; short: string; aria: string; weight: number; active: boolean; narrow: boolean };

type RulerProps = {
  locale: Locale;
  bands: RulerBand[];
  ticks: { year: number; x: number }[];
  needle: number;
  playing: boolean;
  /** The band a press-and-drag on the ruler is hovering, before release commits it. */
  previewId: string | null;
  scrub: ScrubHandlers;
  onBandClick: (id: string, clickDetail: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
};

export default function Ruler({ locale, bands, ticks, needle, playing, previewId, scrub, onBandClick, onPrev, onNext, onTogglePlay }: RulerProps) {
  const m = getMessages(locale).ruler;
  return (
    <section aria-label={m.label} className="erabar">
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <button type="button" className="ctl stepnav" aria-label={m.prev} onClick={onPrev}><Icon name="arrow-left" /></button>
        <div style={{ position: "relative", flex: "1 1 auto", minWidth: 0 }}>
          <div className="ruler" data-scrubbing={previewId ? "" : undefined} {...scrub}>
            {bands.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`band${b.narrow ? " narrow" : ""}`}
                data-band={b.id}
                data-preview={b.id === previewId ? "" : undefined}
                style={{ flexGrow: b.weight }}
                aria-label={b.aria}
                aria-pressed={b.active}
                onClick={(e) => onBandClick(b.id, e.detail)}
              >
                <span className="bl">{b.short}</span>
              </button>
            ))}
            <motion.div className="needle" initial={false} animate={{ left: `${needle}%` }} transition={{ type: "spring", bounce: 0.1, visualDuration: 0.6 }} />
          </div>
          {ticks.map((t) => (
            <span key={t.year} className={`tick${t.year % 200 === 100 ? " minor" : ""}`} style={{ left: `${t.x}%` }}>{t.year}</span>
          ))}
        </div>
        <button type="button" className="ctl stepnav" aria-label={m.next} onClick={onNext}><Icon name="arrow-right" /></button>
        <button type="button" className="ctl solid" onClick={onTogglePlay} aria-label={playing ? m.pauseAria : m.playAria}>
          {playing ? m.pause : m.play}
        </button>
      </div>
    </section>
  );
}
