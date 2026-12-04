import type { ReactNode } from "react";
import type { Option } from "@/types/resource";
import { fieldId } from "@/services/forms/issues";
import styles from "@/ui/form/controls.module.css";

type Base = {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  wide?: boolean;
  /** Visually hide the label (repeater cells that are labelled by their column). Still read by screen readers. */
  hideLabel?: boolean;
  /** DOM id when `fieldId(name)` isn't unique on the page, e.g. one input per list row. */
  id?: string;
};

function idOf({ id, name }: Pick<Base, "id" | "name">): string {
  return id ?? fieldId(name);
}

function describedBy(id: string, error?: string, hint?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);

  return ids.length > 0 ? ids.join(" ") : undefined;
}

function cx(...names: Array<string | false | undefined>): string {
  return names.filter(Boolean).join(" ");
}

type ShellProps = Base & { children: ReactNode };

function FieldShell({ label, error, hint, optional, wide, hideLabel, children, ...props }: ShellProps) {
  const id = idOf(props);

  return (
    <div className={cx(styles.field, wide && styles.wide)}>
      <label htmlFor={id} className={cx(styles.label, hideLabel && "visually-hidden")}>
        {label}
        {optional ? <span className={styles.optional}>optional</span> : null}
      </label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

function controlProps(props: Base) {
  return {
    id: idOf(props),
    name: props.name,
    "aria-invalid": props.error ? true : undefined,
    "aria-describedby": describedBy(idOf(props), props.error, props.hint),
  };
}

type TextFieldProps = Base & {
  defaultValue?: string | null;
  placeholder?: string;
  type?: "text" | "email" | "password" | "url";
  autoComplete?: string;
  list?: string;
  spellCheck?: boolean;
  lang?: string;
};

export function TextField(props: TextFieldProps) {
  return (
    <FieldShell {...props}>
      <input
        {...controlProps(props)}
        className={styles.input}
        type={props.type ?? "text"}
        defaultValue={props.defaultValue ?? ""}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete ?? "off"}
        list={props.list}
        spellCheck={props.spellCheck}
        lang={props.lang}
      />
    </FieldShell>
  );
}

type NumberFieldProps = Base & {
  defaultValue?: number | null;
  /** "integer" for years and sort keys, "decimal" for coordinates. */
  step: "integer" | "decimal";
  min?: number;
  max?: number;
};

export function NumberField(props: NumberFieldProps) {
  return (
    <FieldShell {...props}>
      <input
        {...controlProps(props)}
        className={styles.input}
        type="text"
        inputMode={props.step === "integer" ? "numeric" : "decimal"}
        defaultValue={props.defaultValue ?? ""}
        autoComplete="off"
      />
    </FieldShell>
  );
}

type TextAreaProps = Base & { defaultValue?: string | null; rows?: number; lang?: string };

export function TextArea(props: TextAreaProps) {
  return (
    <FieldShell {...props} wide={props.wide ?? true}>
      <textarea {...controlProps(props)} className={cx(styles.input, styles.textarea)} rows={props.rows ?? 4} defaultValue={props.defaultValue ?? ""} lang={props.lang} />
    </FieldShell>
  );
}

type SelectFieldProps = Base & {
  defaultValue?: string | null;
  options: Option[];
  /** Label for the blank choice. Omit to force a choice ("Choose…"). */
  emptyLabel?: string;
};

export function SelectField(props: SelectFieldProps) {
  return (
    <FieldShell {...props}>
      <select {...controlProps(props)} className={cx(styles.input, styles.select)} defaultValue={props.defaultValue ?? ""}>
        <option value="">{props.emptyLabel ?? "Choose…"}</option>
        {props.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

type CheckboxFieldProps = { name: string; label: string; defaultChecked?: boolean; hint?: string; error?: string };

export function CheckboxField({ name, label, defaultChecked, hint, error }: CheckboxFieldProps) {
  const id = fieldId(name);

  return (
    <div className={styles.field}>
      <label className={styles.check} htmlFor={id}>
        <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} aria-describedby={describedBy(id, error, hint)} />
        {label}
      </label>
      {hint ? (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Read-only display of an immutable value, e.g. the id on edit. */
export function StaticField({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <code className={cx(styles.input, styles.mono, styles.static)}>
        {value}
      </code>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}

