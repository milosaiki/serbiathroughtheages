import type { FormEventHandler, KeyboardEventHandler, Ref } from "react";
import Link from "next/link";
import type { ReferenceLink } from "@/types/form";
import Notice from "@/ui/form/Notice";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/resources/resource/deleteResource/DeleteResource.module.css";

type DeleteResourceProps = {
  label: string;
  singular: string;
  confirming: boolean;
  pending: boolean;
  error: { message: string; references: ReferenceLink[] } | null;
  onStart: () => void;
  onCancel: () => void;
  onKeyDown: KeyboardEventHandler<HTMLElement>;
  onSubmit: FormEventHandler<HTMLFormElement>;
  startRef: Ref<HTMLButtonElement>;
  cancelRef: Ref<HTMLButtonElement>;
};

function References({ references }: { references: ReferenceLink[] }) {
  const linked = references.filter((reference) => reference.href !== null);

  if (linked.length === 0) {
    return null;
  }

  return (
    <ul className={styles.references}>
      {linked.map((reference) => (
        <li key={`${reference.resource ?? ""}:${reference.id}`}>
          <Link href={reference.href ?? "#"}>
            <span className={styles.kind}>{reference.resource}</span> {reference.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function DeleteResource(props: DeleteResourceProps) {
  const { label, singular, confirming, pending, error, onStart, onCancel, onKeyDown, onSubmit, startRef, cancelRef } = props;

  return (
    <section className={styles.zone} aria-labelledby="delete-title" onKeyDown={onKeyDown}>
      <h2 id="delete-title" className={styles.title}>
        Delete {singular}
      </h2>

      {error ? (
        <Notice tone="error">
          {error.message}
          <References references={error.references} />
        </Notice>
      ) : null}

      {confirming ? (
        <form className={styles.confirm} onSubmit={onSubmit} role="group" aria-labelledby="delete-question">
          <input type="hidden" name="label" value={label} />
          <p id="delete-question" className={styles.question}>
            Delete “{label}” permanently? This can&apos;t be undone.
          </p>
          <div className={styles.buttons}>
            <button type="submit" className={`${controls.button} ${controls.dangerSolid}`} disabled={pending}>
              {pending ? "Deleting…" : `Yes, delete ${singular}`}
            </button>
            <button ref={cancelRef} type="button" className={controls.button} onClick={onCancel} disabled={pending}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className={styles.idle}>
          <p className={styles.help}>Removes it from the atlas. Records that reference it block the delete.</p>
          <button ref={startRef} type="button" className={`${controls.button} ${controls.danger}`} onClick={onStart}>
            Delete {singular}…
          </button>
        </div>
      )}
    </section>
  );
}
