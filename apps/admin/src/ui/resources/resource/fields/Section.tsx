import type { ReactNode } from "react";
import type { FormMode } from "@/types/resource";
import { StaticField, TextField } from "@/ui/form/Field";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/resources/resource/Resource.module.css";

type SectionProps = { title: string; children: ReactNode; hint?: string; /** DOM id stem when the title has no Latin letters. */ slug?: string };

export function Section({ title, children, hint, slug }: SectionProps) {
  const id = `section-${slug ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {hint ? <p className={controls.hint}>{hint}</p> : null}
      <div className={controls.grid}>{children}</div>
    </section>
  );
}

type IdFieldProps = { mode: FormMode; id: string | undefined; error?: string; example: string };

/** Editable slug on create (prefilled when drafted from a suggestion), read-only afterwards (ids are immutable). */
export function IdField({ mode, id, error, example }: IdFieldProps) {
  if (mode === "update" && id) {
    return <StaticField label="Id" value={id} hint="Ids are permanent." />;
  }

  return <TextField name="id" label="Id" defaultValue={id} error={error} hint={`Lowercase letters, digits and hyphens, e.g. ${example}. Can't be changed later.`} spellCheck={false} />;
}
