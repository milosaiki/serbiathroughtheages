import type { ReactNode, Ref } from "react";
import type { FieldErrors } from "@/types/form";
import { fieldId, humanizePath } from "@/services/forms/issues";
import styles from "@/ui/form/controls.module.css";

type NoticeProps = {
  tone: "success" | "error" | "info";
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
};

const TONES = { success: styles.success, error: styles.noticeError, info: "" };

/** Inline status message. Success and info are polite live regions; errors are alerts. */
export default function Notice({ tone, title, children, actions }: NoticeProps) {
  return (
    <div className={`${styles.notice} ${TONES[tone]}`} role={tone === "error" ? "alert" : "status"}>
      <div className={styles.noticeBody}>
        {title ? <span className={styles.noticeTitle}>{title} </span> : null}
        {children}
      </div>
      {actions}
    </div>
  );
}

type ErrorSummaryProps = {
  message: string;
  errors: FieldErrors;
  summaryRef?: Ref<HTMLDivElement>;
};

/** Focus target after a failed submit: the message plus a link to every invalid field. */
export function ErrorSummary({ message, errors, summaryRef }: ErrorSummaryProps) {
  const entries = Object.entries(errors);

  return (
    <div ref={summaryRef} tabIndex={-1} className={`${styles.notice} ${styles.noticeError}`} role="alert" aria-labelledby="error-summary-title">
      <span id="error-summary-title" className={styles.noticeTitle}>
        {message}
      </span>
      {entries.length > 0 ? (
        <ul className={styles.summaryList}>
          {entries.map(([path, text]) => (
            <li key={path}>
              {path === "" ? text : <a href={`#${fieldId(path)}`}>{`${humanizePath(path)}: ${text}`}</a>}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
