"use client";

import { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import type { Atlas as AtlasData } from "@/types/history";
import AtlasView from "@/ui/atlas/Atlas";
import { useActiveStep } from "@/hooks/useActiveStep";
import { useAutoplay } from "@/hooks/useAutoplay";
import { useTerritory } from "@/hooks/useTerritory";
import { usePlacePopover } from "@/hooks/usePlacePopover";
import { useRulerScrub } from "@/hooks/useRulerScrub";
import { useMapCamera } from "@/hooks/useMapCamera";
import { useDrawerStore } from "@/store/drawerStore";
import { useApplyTone } from "@/components/tone/ToneSync";
import { eraIndex, findBattle, firstReignOfEra, previousBorderEra, reignOfBattle } from "@/services/history/selectors";
import { TONES } from "@/services/history/tone";
import { cameraPan, mapView, nextView, type MapViewId } from "@/services/geo/view";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";
import { buildMapLayers, buildRuler, buildSteps, nameRoom, placeCard, visiblePlaces } from "./viewModel";

type AtlasProps = { locale: Locale; atlas: AtlasData };

function useFocusBattle(atlas: AtlasData, focusBattleId: string | undefined, scrollTo: (i: number) => void) {
  useEffect(() => {
    if (!focusBattleId) {
      return;
    }
    const battle = findBattle(atlas, focusBattleId);
    const reign = battle ? reignOfBattle(atlas, battle) : undefined;
    if (!reign) {
      return;
    }
    const timer = window.setTimeout(() => scrollTo(atlas.reigns.indexOf(reign)), 120);
    return () => window.clearTimeout(timer);
  }, [atlas, focusBattleId, scrollTo]);
}

export default function Atlas({ locale, atlas }: AtlasProps) {
  const focusBattleId = useSearchParams().get("focus") ?? undefined;
  const reducedMotion = Boolean(useReducedMotion());
  const openPerson = useDrawerStore((s) => s.openPerson);
  const { active, scrollTo } = useActiveStep(atlas.reigns.length, reducedMotion);
  const autoplay = useAutoplay(active, atlas.reigns.length, scrollTo);
  const [viewId, setViewId] = useState<MapViewId>("tilted");
  const [showGhost, setShowGhost] = useState(true);
  const [showModern, setShowModern] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<string | null>(null);
  useFocusBattle(atlas, focusBattleId, scrollTo);
  useEffect(() => setSelectedPlace(null), [active]);

  const reign = atlas.reigns[active];
  const eraIdx = eraIndex(atlas, reign.eraId);
  const tone = TONES[reign.tone];
  useApplyTone(reign.tone, reign.eraId);

  const layers = useMemo(() => buildMapLayers(atlas, eraIdx, reign, focusBattleId ?? null, locale), [atlas, eraIdx, reign, focusBattleId, locale]);
  const places = useMemo(() => visiblePlaces(atlas, reign, layers.cityIds, selectedPlace), [atlas, reign, layers.cityIds, selectedPlace]);
  const nameFrom = useMemo(() => nameRoom(layers.cities, layers.pins, places), [layers, places]);
  const steps = useMemo(() => buildSteps(atlas, active, locale), [atlas, active, locale]);
  const ruler = useMemo(() => buildRuler(atlas, eraIdx, reign), [atlas, eraIdx, reign]);
  const pan = useMemo(() => cameraPan(layers.era.border ?? previousBorderEra(atlas, eraIdx)?.border ?? null), [atlas, eraIdx, layers.era.border]);
  const territory = useTerritory(layers.era, reducedMotion);
  const visibleSelection = places.some((p) => p.id === selectedPlace) ? selectedPlace : null;
  const popover = usePlacePopover(visibleSelection, () => setSelectedPlace(null));
  const camera = useMapCamera();

  function selectEra(id: string) {
    autoplay.stop();
    scrollTo(firstReignOfEra(atlas, id));
  }
  const scrub = useRulerScrub(selectEra);

  return (
    <AtlasView
      locale={locale}
      ruler={{ ...ruler, playing: autoplay.playing, previewId: scrub.previewId, scrub: scrub.handlers }}
      steps={steps}
      map={{
        stageRef: popover.stageRef,
        camRef: camera.camRef,
        zoomLevel: camera.level,
        reducedMotion,
        view: mapView(viewId),
        pan,
        territory: territory.points,
        territoryVisible: territory.visible,
        ghost: layers.ghost,
        showGhost,
        showModern,
        kosovo: layers.kosovo,
        seaLabels: layers.seaLabels,
        neighbors: layers.neighbors,
        cities: layers.cities,
        pins: layers.pins,
        pinsKey: String(active),
        places,
        nameFrom,
        placeCard: placeCard(atlas, visibleSelection, locale),
        emblem: tone.emblem,
        arms: layers.arms,
        emblemKey: layers.arms?.src ?? tone.emblem,
        realm: getMessages(locale).realms[reign.tone],
        yearsLabel: layers.yearsLabel,
        caption: layers.caption,
        noState: !layers.era.border,
        kosovoNote: layers.kosovoNote,
        onSelectPlace: setSelectedPlace,
        onClosePlace: popover.close,
        onToggleGhost: () => setShowGhost((v) => !v),
        onToggleModern: () => setShowModern((v) => !v),
        onCycleView: () => setViewId((v) => nextView(v)),
        onZoomIn: camera.zoomIn,
        onZoomOut: camera.zoomOut,
        onZoomReset: camera.reset,
      }}
      onBandClick={scrub.onBandClick}
      onPrev={() => scrollTo(active - 1)}
      onNext={() => scrollTo(active + 1)}
      onTogglePlay={autoplay.toggle}
      onOpenPerson={openPerson}
    />
  );
}
