import Link from "next/link";
import type { DashboardCard } from "@/types/resource";
import controls from "@/ui/form/controls.module.css";
import Notice from "@/ui/form/Notice";
import styles from "@/ui/dashboard/Dashboard.module.css";


type DashboardProps = { cards: DashboardCard[]; publicSiteUrl: string };

function Card({ card }: { card: DashboardCard }) {
  return (
    <li className={styles.card}>
      <Link href={card.href} className={styles.cardLink}>
        <span className={styles.count}>{card.count ?? "—"}</span>
        <span className={styles.label}>{card.label}</span>
      </Link>
      <p className={styles.description}>{card.count === null ? "Couldn't load the count." : card.description}</p>
      <Link href={card.newHref} className={styles.new}>
        New {card.singular}
      </Link>
    </li>
  );
}

export default function Dashboard({ cards, publicSiteUrl }: DashboardProps) {
  return (
    <div className={styles.dashboard}>
      <ul className={styles.grid}>
        {cards.map((card) => (
          <Card key={card.resource} card={card} />
        ))}
      </ul>
      <div className={styles.site}>
        <div>
          <h2 className={styles.siteTitle}>Public atlas</h2>
          <p className={styles.description}>Saved changes reach the site within a minute.</p>
        </div>
        <a href={publicSiteUrl} className={controls.button} target="_blank" rel="noreferrer">
          Open the public site <span aria-hidden="true">↗</span>
          <span className="visually-hidden">(opens in a new tab)</span>
        </a>
      </div>
    </div>
  );
}

Dashboard.Loading = function DashboardLoading() {
  return (
    <ul className={styles.grid} aria-busy="true" aria-label="Loading counts">
      {Array.from({ length: 7 }, (_, index) => (
        <li key={index} className={`${styles.card} ${styles.skeleton}`} />
      ))}
    </ul>
  );
};

Dashboard.Error = function DashboardError({ retryHref }: { retryHref: string }) {
  return (
    <Notice
      tone="error"
      title="Couldn't reach the api."
      actions={
        <a href={retryHref} className={controls.button}>
          Try again
        </a>
      }
    >
      None of the content counts loaded. Check that the api is running.
    </Notice>
  );
};
