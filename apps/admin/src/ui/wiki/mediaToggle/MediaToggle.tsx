import type { FormEventHandler } from "react";
import type { ActionState } from "@/types/sync";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/wiki/WikiPanel.module.css";

type MediaToggleProps = { hidden: boolean; alt: string; roleLabel: string; pending: boolean; state: ActionState; onSubmit: FormEventHandler<HTMLFormElement> };

function label(hidden: boolean, pending: boolean): string {
  if (pending) {
    return hidden ? "Unhiding…" : "Hiding…";
  }

  return hidden ? "Unhide" : "Hide";
}

export default function MediaToggle({ hidden, alt, roleLabel, pending, state, onSubmit }: MediaToggleProps) {
  return (
    <form className={styles.toggle} onSubmit={onSubmit} aria-busy={pending}>
      <button type="submit" className={`${controls.button} ${controls.ghost}`} disabled={pending}>
        {label(hidden, pending)}
        <span className="visually-hidden"> {roleLabel.toLowerCase()} “{alt}”</span>
      </button>
      {state.status === "error" ? (
        <span className={styles.error} role="alert">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
