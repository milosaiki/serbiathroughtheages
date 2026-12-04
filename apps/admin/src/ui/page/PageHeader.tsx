import type { ReactNode } from "react";
import Link from "next/link";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/page/PageHeader.module.css";

type PageHeaderProps = {
  title: string;
  eyebrow?: { label: string; href?: string };
  description?: string;
  /** Primary call to action, e.g. "New battle". */
  action?: { href: string; label: string };
  /** Secondary link that opens in a new tab, e.g. the public page for this record. */
  external?: { href: string; label: string };
  actions?: ReactNode;
};

export default function PageHeader({ title, eyebrow, description, action, external, actions }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        {eyebrow ? (
          <p className={styles.eyebrow}>
            {eyebrow.href ? <Link href={eyebrow.href}>{eyebrow.label}</Link> : eyebrow.label}
          </p>
        ) : null}
        <h1 className={styles.title}>{title}</h1>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {action || external || actions ? (
        <div className={styles.actions}>
          {actions}
          {external ? (
            <a href={external.href} className={controls.button} target="_blank" rel="noreferrer">
              {external.label} <span aria-hidden="true">↗</span>
              <span className="visually-hidden">(opens in a new tab)</span>
            </a>
          ) : null}
          {action ? (
            <Link href={action.href} className={`${controls.button} ${controls.primary}`}>
              {action.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

PageHeader.Loading = function PageHeaderLoading() {
  return (
    <header className={styles.header} aria-hidden="true">
      <div className={styles.text}>
        <span className={`${styles.skeleton} ${styles.skeletonEyebrow}`} />
        <span className={`${styles.skeleton} ${styles.skeletonTitle}`} />
      </div>
    </header>
  );
};
