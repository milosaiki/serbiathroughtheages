import type { ReactNode } from "react";
import type { FieldErrors } from "@/types/form";
import { ENGLISH_SUFFIX, SR } from "@/services/forms/translations";
import { TextArea, TextField } from "@/ui/form/Field";
import { Section } from "@/ui/resources/resource/fields/Section";
import controls from "@/ui/form/controls.module.css";

const LANG = "sr-Cyrl";
const HINT = "Leave a field empty to show the English text. Serbian Latin is generated automatically.";

/** The Serbian (Cyrillic) overlay section every resource form ends with. */
export function SerbianSection({ children }: { children: ReactNode }) {
  return (
    <Section title="Српски (ћирилица)" slug="serbian" hint={HINT}>
      {children}
    </Section>
  );
}

/** Input name for a field of the overlay. */
export function srName(field: string): string {
  return `${SR}.${field}`;
}

type SrFieldProps = { field: string; label: string; value: string | undefined; errors: FieldErrors; hint?: string; wide?: boolean };

export function SrText({ field, label, value, errors, hint, wide }: SrFieldProps) {
  const name = srName(field);

  return <TextField name={name} label={label} defaultValue={value} error={errors[name]} hint={hint} wide={wide} lang={LANG} />;
}

export function SrArea({ field, label, value, errors, hint, rows }: SrFieldProps & { rows?: number }) {
  const name = srName(field);

  return <TextArea name={name} label={label} defaultValue={value} error={errors[name]} hint={hint} rows={rows ?? 4} lang={LANG} />;
}

type SrMatchedProps = {
  /** Input path stem under the overlay, e.g. `neighbors` or `generations.0`. */
  field: string;
  legend: string;
  /** The English texts, one input each, shown as its label. */
  english: string[];
  /** Stored Serbian texts, matched to `english` by index. */
  values: string[] | undefined;
  errors: FieldErrors;
};

/** One Serbian input per English item; a hidden twin keeps the English text so a gap can fall back to it. */
export function SrMatched({ field, legend, english, values, errors }: SrMatchedProps) {
  if (english.length === 0) {
    return null;
  }

  return (
    <fieldset className={controls.group}>
      <legend className={controls.groupLegend}>{legend}</legend>
      {english.map((label, index) => {
        const name = srName(`${field}.${index}`);

        return (
          <div key={name}>
            <input type="hidden" name={`${name}.${ENGLISH_SUFFIX}`} value={label} />
            <TextField name={name} label={label} defaultValue={values?.[index]} error={errors[name]} lang={LANG} />
          </div>
        );
      })}
    </fieldset>
  );
}
