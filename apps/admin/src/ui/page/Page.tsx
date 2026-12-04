import type { ReactNode } from "react";
import styles from "@/ui/page/Page.module.css";

/** Vertical rhythm for a page's header, notices and content. */
export default function Page({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}
