import { motion } from "motion/react";
import Icon from "@/ui/icon/Icon";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

type FrameProps = {
  locale: Locale;
  label: string;
  canGoBack: boolean;
  panelRef: React.RefObject<HTMLDivElement | null>;
  onBack: () => void;
  onClose: () => void;
  children: React.ReactNode;
};

export default function PersonDrawerFrame({ locale, label, canGoBack, panelRef, onBack, onClose, children }: FrameProps) {
  const m = getMessages(locale);
  return (
    <div className="drawer-root">
      <motion.div className="scrim" aria-hidden="true" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
      <motion.div ref={panelRef} tabIndex={-1} className="panel" role="dialog" aria-modal="true" aria-label={label} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%", transition: { type: "spring", bounce: 0, visualDuration: 0.28 } }} transition={{ type: "spring", bounce: 0, visualDuration: 0.4 }}>
        <div className="panel-bar">
          {canGoBack ? (
            <button type="button" className="ctl" onClick={onBack}><Icon name="arrow-left" size={15} />{m.common.back}</button>
          ) : (
            <span className="eyebrow" style={{ color: "var(--dim)" }}>{m.person.figure}</span>
          )}
          <button type="button" className="ctl" aria-label={m.common.close} onClick={onClose}><Icon name="close" size={15} /></button>
        </div>
        <div style={{ padding: "30px clamp(20px, 5vw, 30px) 48px" }}>{children}</div>
      </motion.div>
    </div>
  );
}
