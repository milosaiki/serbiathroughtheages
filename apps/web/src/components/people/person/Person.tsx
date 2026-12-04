"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Atlas } from "@/types/history";
import PersonView from "@/ui/people/person/Person";
import PersonDrawerFrame from "@/ui/people/person/PersonDrawerFrame";
import { useDrawerStore } from "@/store/drawerStore";
import { useModalFocus } from "@/hooks/useModalFocus";
import { findPerson } from "@/services/history/selectors";
import { personDetail } from "@/services/history/personDetail";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

function useEscapeToClose(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) {
      return;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
}

export default function Person({ locale, atlas }: { locale: Locale; atlas: Atlas }) {
  const stack = useDrawerStore((s) => s.stack);
  const openPerson = useDrawerStore((s) => s.openPerson);
  const back = useDrawerStore((s) => s.back);
  const close = useDrawerStore((s) => s.close);
  const currentId = stack[stack.length - 1];
  const person = currentId ? findPerson(atlas, currentId) : undefined;
  const panelRef = useRef<HTMLDivElement>(null);
  useEscapeToClose(Boolean(currentId), close);
  useModalFocus(Boolean(currentId), currentId, panelRef);

  return (
    <AnimatePresence>
      {currentId ? (
        <PersonDrawerFrame key="drawer" locale={locale} label={person?.name ?? getMessages(locale).person.fallback} canGoBack={stack.length > 1} panelRef={panelRef} onBack={back} onClose={close}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={currentId} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ type: "spring", bounce: 0, visualDuration: 0.3 }}>
              {person ? <PersonView locale={locale} person={personDetail(atlas, person, locale)} onOpenPerson={openPerson} onNavigate={close} /> : <PersonView.NotFound locale={locale} onClose={close} />}
            </motion.div>
          </AnimatePresence>
        </PersonDrawerFrame>
      ) : null}
    </AnimatePresence>
  );
}
