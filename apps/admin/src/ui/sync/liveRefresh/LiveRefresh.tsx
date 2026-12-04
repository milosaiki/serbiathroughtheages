import styles from "@/ui/sync/Sync.module.css";

/** Quiet indicator next to a running run: live while visible, paused while the tab is hidden. */
export default function LiveRefresh({ live }: { live: boolean }) {
  return (
    <span className={styles.live} data-live={live ? "true" : "false"}>
      <span className={styles.liveDot} aria-hidden="true" />
      {live ? "Updating every 3 s" : "Updates paused"}
    </span>
  );
}
