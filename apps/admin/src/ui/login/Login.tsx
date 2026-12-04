import type { FormEventHandler, Ref } from "react";
import type { FieldErrors } from "@/types/form";
import { TextField } from "@/ui/form/Field";
import Notice from "@/ui/form/Notice";
import { BrandMark } from "@/ui/shell/Shell";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/login/Login.module.css";

type LoginProps = {
  next: string;
  expired: boolean;
  error: { message: string; fieldErrors: FieldErrors } | null;
  email: string;
  pending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  errorRef: Ref<HTMLDivElement>;
};

export default function Login({ next, expired, error, email, pending, onSubmit, errorRef }: LoginProps) {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <BrandMark />
          <div>
            <p className={styles.eyebrow}>Srbija kroz vekove</p>
            <h1 className={styles.title}>Sign in to the content admin</h1>
          </div>
        </div>

        {expired ? <Notice tone="info">Your session expired. Sign in again to continue.</Notice> : null}

        <form className={styles.form} onSubmit={onSubmit} noValidate aria-busy={pending}>
          <input type="hidden" name="next" value={next} />
          {error ? (
            <div ref={errorRef} tabIndex={-1}>
              <Notice tone="error">{error.message}</Notice>
            </div>
          ) : null}
          <TextField name="email" label="Email" type="email" autoComplete="username" defaultValue={email} error={error?.fieldErrors.email} spellCheck={false} />
          <TextField name="password" label="Password" type="password" autoComplete="current-password" error={error?.fieldErrors.password} />
          <button type="submit" className={`${controls.button} ${controls.primary} ${styles.submit}`} disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
