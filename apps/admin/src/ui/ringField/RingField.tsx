import type { RingStatus } from "@/services/forms/ring";
import { fieldId } from "@/services/forms/issues";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/ringField/RingField.module.css";

type RingFieldProps = {
  name: string;
  label: string;
  clearLabel: string;
  hint?: string;
  error?: string;
  text: string;
  cleared: boolean;
  status: RingStatus;
  onTextChange: (text: string) => void;
  onClearedChange: (cleared: boolean) => void;
};

function statusText(status: RingStatus, cleared: boolean): string {
  if (cleared) {
    return "Will be saved as empty (null).";
  }

  if (status.kind === "empty") {
    return "Empty: saved as null.";
  }

  if (status.kind === "invalid") {
    return `Invalid: ${status.message}`;
  }

  return `${status.points} points`;
}

export default function RingField({ name, label, clearLabel, hint, error, text, cleared, status, onTextChange, onClearedChange }: RingFieldProps) {
  const id = fieldId(name);
  const invalid = !cleared && status.kind === "invalid";
  const described = [`${id}-status`, hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");

  return (
    <div className={`${controls.field} ${controls.wide}`}>
      <div className={styles.head}>
        <label htmlFor={id} className={controls.label}>
          {label}
          <span className={controls.optional}>JSON [lon, lat] pairs</span>
        </label>
        <span id={`${id}-status`} className={`${styles.status} ${invalid ? styles.bad : status.kind === "ok" && !cleared ? styles.ok : ""}`} aria-live="polite">
          {statusText(status, cleared)}
        </span>
      </div>
      <textarea
        id={id}
        name={name}
        className={`${controls.input} ${controls.textarea} ${controls.mono} ${styles.textarea}`}
        rows={8}
        spellCheck={false}
        value={text}
        disabled={cleared}
        aria-invalid={error || invalid ? true : undefined}
        aria-describedby={described}
        onChange={(event) => onTextChange(event.target.value)}
      />
      <label className={controls.check}>
        <input type="checkbox" name={`${name}.clear`} checked={cleared} onChange={(event) => onClearedChange(event.target.checked)} />
        {clearLabel}
      </label>
      {hint ? (
        <span id={`${id}-hint`} className={controls.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className={controls.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
