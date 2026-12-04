import type { FormEventHandler, KeyboardEventHandler, Ref } from "react";
import type { ActionState } from "@/types/sync";
import { TextField } from "@/ui/form/Field";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/wiki/WikiPanel.module.css";

type WikiLinkProps = {
  currentTitle: string | null;
  editing: boolean;
  confirming: boolean;
  setState: ActionState;
  unlinkState: ActionState;
  setPending: boolean;
  unlinkPending: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSubmitLink: FormEventHandler<HTMLFormElement>;
  onStartUnlink: () => void;
  onCancelUnlink: () => void;
  onUnlinkKeyDown: KeyboardEventHandler<HTMLElement>;
  onSubmitUnlink: FormEventHandler<HTMLFormElement>;
  editRef: Ref<HTMLButtonElement>;
  unlinkRef: Ref<HTMLButtonElement>;
  cancelUnlinkRef: Ref<HTMLButtonElement>;
};

function Message({ state }: { state: ActionState }) {
  if (state.status === "idle") {
    return null;
  }

  return (
    <p className={state.status === "error" ? styles.error : styles.status} role={state.status === "error" ? "alert" : "status"}>
      {state.message}
    </p>
  );
}

function LinkForm(props: WikiLinkProps) {
  const { currentTitle, setState, setPending, onCancelEdit, onSubmitLink } = props;

  return (
    <form className={styles.linkForm} onSubmit={onSubmitLink} noValidate aria-busy={setPending}>
      <TextField
        name="wikipediaTitle"
        label="Wikipedia article: title or link"
        defaultValue={currentTitle}
        placeholder="Serbian Empire or https://en.wikipedia.org/wiki/Serbian_Empire"
        error={setState.status === "error" ? (setState.fieldError ?? setState.message) : undefined}
        hint="The English article's title (e.g. Battle of Kosovo) or its URL, pasted from the address bar. Pinned: the sync won't re-match it."
        spellCheck={false}
      />
      <div className={styles.buttons}>
        <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={setPending}>
          {setPending ? "Saving…" : "Save link"}
        </button>
        <button type="button" className={`${controls.button} ${controls.ghost}`} onClick={onCancelEdit} disabled={setPending}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function UnlinkConfirm(props: WikiLinkProps) {
  const { currentTitle, unlinkPending, onCancelUnlink, onSubmitUnlink, cancelUnlinkRef } = props;

  return (
    <form className={styles.confirm} onSubmit={onSubmitUnlink} role="group" aria-labelledby="unlink-question">
      <p id="unlink-question" className={styles.question}>
        Unlink “{currentTitle}”? The next sync may match this record again automatically.
      </p>
      <div className={styles.buttons}>
        <button type="submit" className={`${controls.button} ${controls.dangerSolid}`} disabled={unlinkPending}>
          {unlinkPending ? "Unlinking…" : "Yes, unlink"}
        </button>
        <button ref={cancelUnlinkRef} type="button" className={controls.button} onClick={onCancelUnlink} disabled={unlinkPending}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Change / unlink controls under the linked article. */
export default function WikiLink(props: WikiLinkProps) {
  const { currentTitle, editing, confirming, setState, unlinkState, onEdit, onStartUnlink, onUnlinkKeyDown, editRef, unlinkRef } = props;

  return (
    <div className={styles.linkActions} onKeyDown={onUnlinkKeyDown}>
      {editing ? <LinkForm {...props} /> : null}
      {confirming ? <UnlinkConfirm {...props} /> : null}
      {!editing && !confirming ? (
        <div className={styles.buttons}>
          <button ref={editRef} type="button" className={controls.button} onClick={onEdit}>
            {currentTitle ? "Change link" : "Link an article"}
          </button>
          {currentTitle ? (
            <button ref={unlinkRef} type="button" className={`${controls.button} ${controls.danger}`} onClick={onStartUnlink}>
              Unlink…
            </button>
          ) : null}
        </div>
      ) : null}
      {!editing ? <Message state={setState} /> : null}
      <Message state={unlinkState} />
    </div>
  );
}
