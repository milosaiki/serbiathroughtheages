import type { FormEventHandler } from "react";
import type { ActionState } from "@/types/sync";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/sync/Sync.module.css";

type SyncNowProps = { pending: boolean; running: boolean; state: ActionState; onSubmit: FormEventHandler<HTMLFormElement> };

function buttonLabel(pending: boolean, running: boolean): string {
  if (pending) {
    return "Starting…";
  }

  return running ? "Sync running…" : "Sync now";
}

export default function SyncNow({ pending, running, state, onSubmit }: SyncNowProps) {
  return (
    <form className={styles.syncNow} onSubmit={onSubmit} aria-busy={pending}>
      <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={pending || running}>
        {buttonLabel(pending, running)}
      </button>
      <span className={state.status === "error" ? styles.syncError : styles.syncStatus} role={state.status === "error" ? "alert" : "status"}>
        {state.status === "idle" ? "" : state.message}
      </span>
    </form>
  );
}
