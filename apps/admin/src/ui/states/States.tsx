import Link from "next/link";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/states/States.module.css";

type ErrorStateProps = { title: string; message: string; digest?: string; onRetry?: () => void };

export function ErrorState({ title, message, digest, onRetry }: ErrorStateProps) {
  return (
    <section className={styles.state} role="alert">
      <h1 className={styles.title}>{title}</h1>
      <p>{message}</p>
      {digest ? <p className={styles.digest}>Reference: {digest}</p> : null}
      <div className={styles.actions}>
        {onRetry ? (
          <button type="button" className={`${controls.button} ${controls.primary}`} onClick={onRetry}>
            Try again
          </button>
        ) : null}
        <Link href="/" className={controls.button}>
          Go to the dashboard
        </Link>
      </div>
    </section>
  );
}

export function NotFoundState({ what }: { what: string }) {
  return (
    <section className={styles.state}>
      <h1 className={styles.title}>Not found</h1>
      <p>{what}</p>
      <div className={styles.actions}>
        <Link href="/" className={controls.button}>
          Go to the dashboard
        </Link>
      </div>
    </section>
  );
}
