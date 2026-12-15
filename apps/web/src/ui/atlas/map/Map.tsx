import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import geo from "@/data/geo.json";
import type { ImageVM, PlaceKind } from "@/types/history";
import type { ZoomLevel } from "@/services/geo/camera";
import type { MapView } from "@/services/geo/view";
import type { EmblemKind } from "@/services/history/tone";
import Emblem from "@/ui/emblem/Emblem";
import Icon from "@/ui/icon/Icon";
import { type Locale, localePath } from "@/services/i18n/locales";
import { format, getMessages } from "@/services/i18n/messages";
import { PlaceIcon } from "./icons";

export type MapLabelVM = { key: string; label: string; x: number; y: number };
export type MapCityVM = MapLabelVM & { capital: boolean };
export type MapPinVM = { id: string; label: string; aria: string; x: number; y: number; highlighted: boolean };
export type MapPlaceVM = { id: string; name: string; kind: PlaceKind; x: number; y: number; selected: boolean };
export type PlaceCardVM = { id: string; name: string; kind: PlaceKind; years: string; description: string };

export type MapProps = {
  locale: Locale;
  stageRef: React.RefObject<HTMLDivElement | null>;
  /** The reader's pan/zoom layer, driven by useMapCamera outside React. */
  camRef: React.RefObject<HTMLDivElement | null>;
  zoomLevel: ZoomLevel;
  reducedMotion: boolean;
  view: MapView;
  pan: { x: number; y: number };
  territory: string;
  territoryVisible: boolean;
  ghost: string;
  showGhost: boolean;
  showModern: boolean;
  kosovo: string;
  seaLabels: MapLabelVM[];
  neighbors: MapLabelVM[];
  cities: MapCityVM[];
  pins: MapPinVM[];
  pinsKey: string;
  places: MapPlaceVM[];
  /** Per pin and per place: the on-screen map width (`--w`) from which its name shows. */
  nameFrom: { pins: number[]; places: number[] };
  placeCard: PlaceCardVM | null;
  emblem: EmblemKind;
  /** The era's Commons coat of arms, shown instead of the drawn emblem. */
  arms: ImageVM | null;
  /** Changes whenever the badge does (a new image or a new drawn emblem), so the swap animates. */
  emblemKey: string;
  realm: string;
  yearsLabel: string;
  caption: string;
  noState: boolean;
  /** Caption for the dashed Kosovo layer; null when the era has none. */
  kosovoNote: string | null;
  onSelectPlace: (id: string | null) => void;
  onClosePlace: () => void;
  onToggleGhost: () => void;
  onToggleModern: () => void;
  onCycleView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
};

const CROSS = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
    <path d="m5 5 14 14M19 5 5 19" />
  </svg>
);

/** A length in the map's own units that keeps its on-screen size at every zoom (`--z`, set by useMapCamera). */
function fixed(units: number): string {
  return `calc(${units}px / var(--z))`;
}

function from(width: number): React.CSSProperties {
  return { "--from": width.toFixed(0) } as React.CSSProperties;
}

function Billboard({ view, children }: { view: MapView; children: React.ReactNode }) {
  return <div className="bb" style={{ transform: view.billboard }}>{children}</div>;
}

function Anchor({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return <div className="anchor" style={{ left: `${x}%`, top: `${y}%` }}>{children}</div>;
}

function Terrain({ p }: { p: MapProps }) {
  return (
    <>
      <div className="slab s-b" /><div className="slab s-t" /><div className="slab s-l" /><div className="slab s-r" />
      <img src="/relief.jpg" srcSet="/relief-1216.webp 1216w, /relief-2432.webp 2432w" sizes={p.zoomLevel === "overview" ? "(max-width: 900px) 130vw, 85vw" : "2432px"} alt="" draggable={false} />
      <svg viewBox="0 0 608 457.6" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="landclip"><path d={geo.land} /></clipPath></defs>
        <path d={geo.riv3} fill="none" stroke="#8DC0EA" style={{ strokeWidth: fixed(0.7) }} strokeLinecap="round" opacity=".8" />
        <path d={geo.riv2} fill="none" stroke="#8DC0EA" style={{ strokeWidth: fixed(1.1) }} strokeLinecap="round" opacity=".9" />
        <path d={geo.riv1} fill="none" stroke="#9CCDF2" style={{ strokeWidth: fixed(1.8) }} strokeLinecap="round" />
        <path className="fade-svg" d={geo.borders} fill="none" stroke="#FFFFFF" style={{ strokeWidth: fixed(0.7), strokeDasharray: fixed(2.5), opacity: p.showModern ? 0.6 : 0 }} />
        <polygon className="fade-svg" points={p.ghost} clipPath="url(#landclip)" fill="none" style={{ strokeWidth: fixed(1.4), strokeDasharray: `${fixed(5)} ${fixed(4)}`, stroke: "var(--terr-line)", opacity: p.showGhost && p.ghost ? 0.7 : 0 }} />
        <polygon className="fade-svg" points={p.territory} clipPath="url(#landclip)" fill="#000" fillOpacity={p.territoryVisible ? 0.4 : 0} style={{ transform: `translate(${fixed(3)}, ${fixed(5)})` }} />
      </svg>
      <svg className="lift" viewBox="0 0 608 457.6" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="landclip-lift"><path d={geo.land} /></clipPath></defs>
        <polygon className="fade-svg" points={p.territory} clipPath="url(#landclip-lift)" fillOpacity={p.territoryVisible ? 0.3 : 0} strokeOpacity={p.territoryVisible ? 1 : 0} strokeLinejoin="round" style={{ strokeWidth: fixed(1.5), fill: "var(--terr)", stroke: "var(--terr-line)" }} />
        <polygon className="fade-svg" points={p.kosovo} fillOpacity=".16" style={{ strokeWidth: fixed(1.2), strokeDasharray: fixed(3), fill: "var(--terr)", stroke: "var(--terr-line)", opacity: p.kosovo ? 1 : 0 }} />
      </svg>
    </>
  );
}

function Labels({ p }: { p: MapProps }) {
  const v = p.view;
  return (
    <>
      {p.seaLabels.map((l) => (
        <Anchor key={l.key} x={l.x} y={l.y}><Billboard view={v}><span className="sealbl">{l.label}</span></Billboard></Anchor>
      ))}
      {p.neighbors.map((l) => (
        <Anchor key={l.key} x={l.x} y={l.y}>
          <Billboard view={v}><motion.span className="nblbl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>{l.label}</motion.span></Billboard>
        </Anchor>
      ))}
      {p.cities.map((c) => (
        <Anchor key={c.key} x={c.x} y={c.y}>
          <span className={`gdot${c.capital ? " cap" : ""}`} />
          <Billboard view={v}>
            {c.capital ? (
              <span className="capmark"><span className="crown"><PlaceIcon kind="crown" size={18} /></span><span className="citylbl cap" style={{ paddingBottom: 6 }}>{c.label}</span></span>
            ) : (
              <span className="citylbl">{c.label}</span>
            )}
          </Billboard>
        </Anchor>
      ))}
    </>
  );
}

function Places({ p }: { p: MapProps }) {
  return (
    <AnimatePresence>
      {p.places.map((pl, i) => (
        <Anchor key={pl.id} x={pl.x} y={pl.y}>
          <Billboard view={p.view}>
            <motion.button type="button" className="poi" data-place-anchor={pl.id} aria-pressed={pl.selected} aria-label={`${pl.name}, ${getMessages(p.locale).placeKinds[pl.kind]}`} onClick={() => p.onSelectPlace(pl.selected ? null : pl.id)}
              initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ type: "spring", bounce: 0.3, visualDuration: 0.35 }}>
              <span className="poi-ico"><PlaceIcon kind={pl.kind} /></span>
              <span className="poi-stem" />
              <span className="poi-name" style={from(p.nameFrom.places[i])}>{pl.name}</span>
            </motion.button>
          </Billboard>
        </Anchor>
      ))}
    </AnimatePresence>
  );
}

function Pins({ p }: { p: MapProps }) {
  return (
    <AnimatePresence>
      {p.pins.map((pin, i) => (
        <div key={`${p.pinsKey}-${pin.id}`} className="anchor" style={{ left: `${pin.x}%`, top: `${pin.y}%` }}>
          <span className="pshadow" />
          <Billboard view={p.view}>
            <motion.div initial={{ opacity: 0, y: -28 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ type: "spring", bounce: 0.35, visualDuration: 0.45, delay: 0.15 + i * 0.09 }}>
              <Link href={localePath(p.locale, `/battles/${pin.id}`)} className={`pin${pin.highlighted ? " hl" : ""}`} aria-label={pin.aria}>
                <span className="phead">{CROSS}</span>
                <span className="stalk" />
                <span className="lbl" style={from(p.nameFrom.pins[i])}>{pin.label}</span>
              </Link>
            </motion.div>
          </Billboard>
        </div>
      ))}
    </AnimatePresence>
  );
}

function Hud({ p }: { p: MapProps }) {
  const m = getMessages(p.locale).map;
  return (
    <>
      <div className="map-hud" style={{ left: 18, top: 16, display: "flex", gap: 14, alignItems: "center", maxWidth: "70%", pointerEvents: "none" }}>
        <AnimatePresence mode="wait">
          <motion.div key={p.emblemKey} className="era-emblem" initial={{ opacity: 0, scale: 0.8, rotate: -6 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", bounce: 0.25, visualDuration: 0.5 }} style={{ pointerEvents: p.arms ? "auto" : undefined }}>
            <Emblem kind={p.emblem} image={p.arms} size={58} eager />
          </motion.div>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.div key={p.yearsLabel + p.caption} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
            <div className="eyebrow" style={{ fontSize: 11 }}>{p.realm}</div>
            <div className="mono" style={{ fontSize: "clamp(26px, 2.6vw, 38px)", lineHeight: 1.05, color: "var(--gold)", marginTop: 4 }}>{p.yearsLabel}</div>
            <div style={{ fontSize: 13, marginTop: 4, textShadow: "0 1px 3px rgba(0,0,0,.8)" }}>{p.caption}</div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="map-hud" aria-hidden="true" style={{ right: 18, top: 16, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid color-mix(in srgb, var(--gold) 45%, transparent)", borderRadius: 99, background: "color-mix(in srgb, var(--bg) 70%, transparent)" }}>
        <svg width="26" height="26" viewBox="0 0 30 30" style={{ transform: `rotate(${p.view.north}deg)`, transition: "transform .8s var(--ease)" }}><path d="M15 3 18.5 15h-7z" style={{ fill: "var(--gold-deep)" }} /><path d="M15 27 11.5 15h7z" style={{ fill: "color-mix(in srgb, var(--text) 35%, var(--bg))" }} /></svg>
      </div>
      <div className="map-hud map-zoom">
        <button type="button" className="ctl" aria-label={m.zoomIn} title={m.zoomIn} onClick={p.onZoomIn}><Icon name="plus" size={16} /></button>
        <button type="button" className="ctl" aria-label={m.zoomOut} title={m.zoomOut} onClick={p.onZoomOut}><Icon name="minus" size={16} /></button>
        <button type="button" className="ctl" aria-label={m.zoomReset} title={m.zoomReset} onClick={p.onZoomReset}><Icon name="fit" size={16} /></button>
      </div>
    </>
  );
}

function PlacePopover({ locale, card, reducedMotion, onClose }: { locale: Locale; card: PlaceCardVM | null; reducedMotion: boolean; onClose: () => void }) {
  const m = getMessages(locale);
  const from = reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 };
  return (
    <AnimatePresence>
      {card ? (
        <motion.div key={card.id} className="placepop" data-place-popover={card.id} role="dialog" aria-label={card.name} initial={from} animate={{ opacity: 1, scale: 1 }} exit={{ ...from, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }} transition={{ type: "spring", bounce: 0, visualDuration: 0.22 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className="poi-ico" style={{ width: 34, height: 34, flex: "none", background: "var(--gold-deep)", color: "var(--on-accent)" }}><PlaceIcon kind={card.kind} size={18} /></span>
              <div>
                <div className="eyebrow" style={{ fontSize: 11 }}>{m.placeKinds[card.kind]} · {card.years}</div>
                <div className="disp" style={{ fontSize: 20, lineHeight: 1.15, marginTop: 4 }}>{card.name}</div>
              </div>
            </div>
            <button type="button" className="ctl" aria-label={m.common.close} onClick={onClose} style={{ minWidth: 36, minHeight: 36, padding: 0, flex: "none" }}><Icon name="close" size={14} /></button>
          </div>
          <p className="placepop-body">{card.description}</p>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function Meta({ p }: { p: MapProps }) {
  const m = getMessages(p.locale).map;
  const view = m.views[p.view.id];
  return (
    <div className="map-meta">
      <div className="mono map-legend" style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--muted)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span style={{ width: 16, height: 10, background: "color-mix(in srgb, var(--terr) 60%, transparent)", boxShadow: "inset 0 0 0 1px var(--terr-line)" }} />{m.state}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span style={{ width: 9, height: 9, transform: "rotate(45deg)", background: "var(--gold-deep)" }} />{m.battle}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span className="poi-ico" style={{ width: 16, height: 16 }}><PlaceIcon kind="monastery" size={10} /></span>{m.place}</span>
      </div>
      <div className="map-toggles">
        <button type="button" className="toggle" aria-pressed={p.showModern} onClick={p.onToggleModern}><span className="box" />{m.modernBorders}</button>
        <button type="button" className="toggle" aria-pressed={p.showGhost} onClick={p.onToggleGhost}><span className="box" />{m.previousEra}</button>
        <button type="button" className="toggle cycle" onClick={p.onCycleView} aria-label={format(m.viewAria, { view })}>{format(m.view, { view })}<Icon name="rotate" size={13} /></button>
      </div>
    </div>
  );
}

export default function Map(p: MapProps) {
  const m = getMessages(p.locale).map;
  return (
    <section aria-label={m.label} className="mapcol">
      <p className="vh">{format(m.summary, { years: p.yearsLabel })}</p>
      <div ref={p.stageRef} className="stage">
        <div ref={p.camRef} className="cam" data-level={p.zoomLevel}>
          <div className="plane" style={{ left: "50%", top: "53%", width: p.view.width, transform: `translate(-50%, -50%) ${p.view.rotation} translate(${p.pan.x.toFixed(2)}%, ${p.pan.y.toFixed(2)}%)` }}>
            <Terrain p={p} />
            <Labels p={p} />
            <Places p={p} />
            <Pins p={p} />
          </div>
        </div>
        <Hud p={p} />
        <AnimatePresence>
          {p.noState ? (
            <motion.div key="nostate" className="map-hud" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} style={{ left: 0, right: 0, marginInline: "auto", top: "42%", width: "min(360px, calc(100% - 32px))", background: "color-mix(in srgb, var(--bg) 92%, transparent)", border: "1px solid color-mix(in srgb, var(--gold) 45%, transparent)", padding: "18px 22px", textAlign: "center" }}>
              <div className="eyebrow">{m.noStateYears}</div>
              <div className="disp" style={{ fontSize: 24, marginTop: 6 }}>{m.noStateTitle}</div>
              <div className="muted" style={{ fontSize: 14, marginTop: 6, lineHeight: 1.55 }}>{m.noStateBody}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <PlacePopover locale={p.locale} card={p.placeCard} reducedMotion={p.reducedMotion} onClose={p.onClosePlace} />
        {p.kosovoNote ? <p className="map-hud" style={{ left: 18, bottom: 54, maxWidth: 420, fontSize: 12, color: "var(--muted)", margin: 0, lineHeight: 1.5 }}>{p.kosovoNote}</p> : null}
        <Meta p={p} />
      </div>
    </section>
  );
}
