import type { FormEventHandler, Ref } from "react";
import type { ActionState } from "@/types/sync";
import { TextField } from "@/ui/form/Field";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/sources/Sources.module.css";

type AddSourceProps = {
  /** Accessible name of the form, e.g. "Add a source". */
  label: string;
  urlField: string;
  labelField: string;
  urlHint: string;
  state: ActionState;
  pending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  formRef: Ref<HTMLFormElement>;
};

function fieldError(state: ActionState, name: string): string | undefined {
  return state.status === "error" ? state.fieldErrors?.[name] : undefined;
}

/** Form-level line: success, or an error that no single field owns (e.g. the 10-source limit). */
function Message({ state }: { state: ActionState }) {
  if (state.status === "idle") {
    return null;
  }

  if (state.status === "error" && state.fieldErrors && Object.keys(state.fieldErrors).length > 0) {
    return null;
  }

  return (
    <p className={styles.message} data-tone={state.status} role={state.status === "error" ? "alert" : "status"}>
      {state.message}
    </p>
  );
}

export default function AddSource({ label, urlField, labelField, urlHint, state, pending, onSubmit, formRef }: AddSourceProps) {
  return (
    <form ref={formRef} className={styles.add} onSubmit={onSubmit} noValidate aria-label={label} aria-busy={pending}>
      <div className={styles.addFields}>
        <TextField name={urlField} type="url" label="Page URL" placeholder="https://…" hint={urlHint} error={fieldError(state, urlField)} spellCheck={false} />
        <TextField name={labelField} label="Label" optional hint="Shown instead of the address." error={fieldError(state, labelField)} />
        <div className={`${styles.buttons} ${styles.addButtons}`}>
          <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={pending}>
            {pending ? "Adding…" : "Add source"}
          </button>
        </div>
      </div>
      <Message state={state} />
    </form>
  );
}

AddSource.Loading = function AddSourceLoading() {
  return <span className={`${styles.skeleton} ${styles.skeletonForm}`} aria-hidden="true" />;
};
