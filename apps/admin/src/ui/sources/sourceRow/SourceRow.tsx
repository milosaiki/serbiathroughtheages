import type { FormEventHandler, KeyboardEventHandler, Ref } from "react";
import type { ActionState, SourceItem, SourceRead } from "@/types/sync";
import { TextField } from "@/ui/form/Field";
import { SourceKindBadge } from "@/ui/sync/Badges";
import { ExternalLink } from "@/ui/suggestions/suggestion/Suggestion";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/sources/Sources.module.css";

// Labels, URLs and read errors are untrusted text; the href has passed `safeExternalUrl`.

/** Inline label editing. The input submits as `field`; blank clears the label. */
export type LabelEdit = {
  field: string;
  inputId: string;
  editing: boolean;
  pending: boolean;
  error: string | undefined;
  onEdit: () => void;
  onCancel: () => void;
  onKeyDown: KeyboardEventHandler<HTMLElement>;
  onSubmit: FormEventHandler<HTMLFormElement>;
  editRef: Ref<HTMLButtonElement>;
};

type SourceRowProps = {
  row: SourceItem;
  /** Null where the label can't be changed (per-record sources). */
  labelEdit: LabelEdit | null;
  /** Name of the hidden input the switch submits. */
  enabledField: string;
  /** What removing means here, e.g. "Runs stop reading it." */
  removeNote: string;
  confirming: boolean;
  toggleState: ActionState;
  removeState: ActionState;
  togglePending: boolean;
  removePending: boolean;
  onSubmitToggle: FormEventHandler<HTMLFormElement>;
  onStartRemove: () => void;
  onCancelRemove: () => void;
  onRemoveKeyDown: KeyboardEventHandler<HTMLElement>;
  onSubmitRemove: FormEventHandler<HTMLFormElement>;
  removeRef: Ref<HTMLButtonElement>;
  cancelRemoveRef: Ref<HTMLButtonElement>;
};

function Read({ read }: { read: SourceRead }) {
  return (
    <p className={styles.read} data-tone={read.tone}>
      {read.iso ? (
        <time dateTime={read.iso} title={read.exact ?? undefined}>
          {read.text}
        </time>
      ) : (
        <span>{read.text}</span>
      )}
      {read.error ? <span className={styles.readError}>{read.error}</span> : null}
    </p>
  );
}

/** Only failures are shown: a successful toggle or remove is visible in the list itself. */
function ErrorMessage({ state }: { state: ActionState }) {
  if (state.status !== "error") {
    return null;
  }

  return (
    <p className={styles.message} data-tone="error" role="alert">
      {state.message}
    </p>
  );
}

function EnabledSwitch({ row, enabledField, togglePending, onSubmitToggle }: SourceRowProps) {
  if (row.enabled === null) {
    return null;
  }

  return (
    <form onSubmit={onSubmitToggle} aria-busy={togglePending}>
      <input type="hidden" name={enabledField} value={row.enabled ? "false" : "true"} />
      <button type="submit" role="switch" aria-checked={row.enabled} className={styles.switch} disabled={togglePending}>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.thumb} />
        </span>
        Enabled
        <span className="visually-hidden">: {row.title}</span>
      </button>
    </form>
  );
}

function LabelForm({ row, edit }: { row: SourceItem; edit: LabelEdit }) {
  return (
    <form className={styles.labelForm} onSubmit={edit.onSubmit} onKeyDown={edit.onKeyDown} noValidate aria-label={`Edit the label of “${row.title}”`} aria-busy={edit.pending}>
      <TextField
        id={edit.inputId}
        name={edit.field}
        label="Label"
        optional
        defaultValue={row.label}
        placeholder={row.host}
        hint="Shown instead of the address. Leave blank to show the address."
        error={edit.error}
      />
      <div className={`${styles.buttons} ${styles.addButtons}`}>
        <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={edit.pending}>
          {edit.pending ? "Saving…" : "Save label"}
        </button>
        <button type="button" className={`${controls.button} ${controls.ghost}`} onClick={edit.onCancel} disabled={edit.pending}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function EditLabelButton({ row, edit }: { row: SourceItem; edit: LabelEdit | null }) {
  if (!edit) {
    return null;
  }

  return (
    <button ref={edit.editRef} type="button" className={controls.button} onClick={edit.onEdit}>
      {row.label ? "Edit label" : "Add label"}
      <span className="visually-hidden">: {row.title}</span>
    </button>
  );
}

function RemoveConfirm({ row, removeNote, removePending, onCancelRemove, onSubmitRemove, cancelRemoveRef }: SourceRowProps) {
  const questionId = `remove-source-${row.id}`;

  return (
    <form className={styles.confirm} onSubmit={onSubmitRemove} role="group" aria-labelledby={questionId}>
      <p id={questionId} className={styles.question}>
        Remove “{row.title}”? {removeNote}
      </p>
      <div className={styles.buttons}>
        <button type="submit" className={`${controls.button} ${controls.dangerSolid}`} disabled={removePending}>
          {removePending ? "Removing…" : "Yes, remove"}
        </button>
        <button ref={cancelRemoveRef} type="button" className={controls.button} onClick={onCancelRemove} disabled={removePending}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function SourceRow(props: SourceRowProps) {
  const { row, labelEdit, confirming, toggleState, removeState, togglePending, removePending, onStartRemove, onRemoveKeyDown, removeRef } = props;
  const editing = labelEdit?.editing === true;
  const busy = togglePending || removePending || labelEdit?.pending === true;

  return (
    <li className={styles.row} data-enabled={row.enabled === false ? "false" : "true"} aria-busy={busy} onKeyDown={onRemoveKeyDown}>
      <div className={styles.main}>
        <div className={styles.titleLine}>
          <span className={styles.title}>{row.title}</span>
          <SourceKindBadge kind={row.kind} label={row.kindLabel} />
          {row.enabled === false ? <span className={styles.off}>Disabled: skipped by runs</span> : null}
        </div>
        {row.href ? (
          <ExternalLink href={row.href} className={styles.url}>
            {row.url}
          </ExternalLink>
        ) : (
          <span className={styles.url}>{row.url}</span>
        )}
        <Read read={row.read} />
      </div>

      {confirming || editing ? null : (
        <div className={styles.controls}>
          <EditLabelButton row={row} edit={labelEdit} />
          <EnabledSwitch {...props} />
          <button ref={removeRef} type="button" className={`${controls.button} ${controls.danger}`} onClick={onStartRemove}>
            Remove…<span className="visually-hidden"> {row.title}</span>
          </button>
        </div>
      )}
      {confirming ? <RemoveConfirm {...props} /> : null}
      {labelEdit && editing ? <LabelForm row={row} edit={labelEdit} /> : null}

      <ErrorMessage state={toggleState} />
      <ErrorMessage state={removeState} />
    </li>
  );
}
