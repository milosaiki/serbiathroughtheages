"use client";

import { useState } from "react";
import type { Atlas } from "@/types/history";
import BattlesView from "@/ui/battles/Battles";
import { byYear } from "@/services/history/selectors";
import type { Locale } from "@/services/i18n/locales";
import { format, getMessages, type Messages } from "@/services/i18n/messages";

const ALL = "all";

function buildFilters(atlas: Atlas, active: string, m: Messages["battles"]) {
  const eras = atlas.eras.filter((e) => atlas.battles.some((b) => b.eraId === e.id));
  return [{ id: ALL, label: m.all, active: active === ALL }, ...eras.map((e) => ({ id: e.id, label: e.short, active: active === e.id }))];
}

/** "1168–1999": the span of every recorded battle. */
function yearRange(atlas: Atlas): string {
  const years = atlas.battles.map((b) => b.year);
  return years.length === 0 ? "" : `${Math.min(...years)}–${Math.max(...years)}`;
}

export default function Battles({ locale, atlas }: { locale: Locale; atlas: Atlas }) {
  const m = getMessages(locale).battles;
  const [filter, setFilter] = useState(ALL);
  // The first list arrives with the page; only lists the visitor asked for stagger in.
  const [hasFiltered, setHasFiltered] = useState(false);
  const eraById = new Map(atlas.eras.map((e) => [e.id, e]));
  const rows = atlas.battles
    .filter((b) => filter === ALL || b.eraId === filter)
    .sort(byYear)
    .map((b) => ({ id: b.id, year: b.year, name: b.name, place: b.place, eraShort: eraById.get(b.eraId)?.short ?? "", tone: b.tone, result: b.result }));
  const title = filter === ALL ? format(m.every, { range: yearRange(atlas) }) : eraById.get(filter)?.name ?? "";

  function applyFilter(id: string) {
    setHasFiltered(true);
    setFilter(id);
  }

  return <BattlesView locale={locale} title={title} rows={rows} filters={buildFilters(atlas, filter, m)} filterKey={filter} animateRows={hasFiltered} onFilter={applyFilter} />;
}
