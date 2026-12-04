import type { ReactNode, Ref } from "react";
import Link from "next/link";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/shell/Shell.module.css";

export type NavItem = { href: string; label: string; active: boolean; badge?: { count: string; label: string } | null };

/** A labelled block of nav links. The first group (content) has no heading. */
export type NavGroup = { label: string | null; items: NavItem[] };

type ShellProps = {
  email: string | null;
  publicSiteUrl: string;
  logoutAction: () => Promise<void>;
  groups: NavGroup[];
  navOpen: boolean;
  onToggleNav: () => void;
  onCloseNav: () => void;
  menuRef: Ref<HTMLButtonElement>;
  children: ReactNode;
};

export function BrandMark() {
  return (
    <span className={styles.mark} aria-hidden="true">
      С
    </span>
  );
}

function NavLink({ item }: { item: NavItem }) {
  return (
    <Link href={item.href} className={styles.navLink} aria-current={item.active ? "page" : undefined}>
      <span>{item.label}</span>
      {item.badge ? (
        <span className={styles.badge}>
          <span aria-hidden="true">{item.badge.count}</span>
          <span className="visually-hidden">, {item.badge.label}</span>
        </span>
      ) : null}
    </Link>
  );
}

function NavList({ group }: { group: NavGroup }) {
  const headingId = group.label ? `nav-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : undefined;

  return (
    <div className={styles.group}>
      {group.label ? (
        <h2 id={headingId} className={styles.groupLabel}>
          {group.label}
        </h2>
      ) : null}
      <ul className={styles.nav} aria-labelledby={headingId}>
        {group.items.map((item) => (
          <li key={item.href}>
            <NavLink item={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Shell({ email, publicSiteUrl, logoutAction, groups, navOpen, onToggleNav, onCloseNav, menuRef, children }: ShellProps) {
  return (
    <div className={styles.shell} data-nav-open={navOpen ? "true" : "false"}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>

      <header className={styles.header}>
        <button ref={menuRef} type="button" className={`${controls.button} ${controls.ghost} ${styles.menu}`} aria-expanded={navOpen} aria-controls="sidebar" onClick={onToggleNav}>
          <span aria-hidden="true" className={styles.burger} />
          Menu
        </button>
        <Link href="/" className={styles.brand}>
          <BrandMark />
          <span className={styles.brandText}>
            <span className={styles.brandTitle}>Srbija kroz vekove</span>
            <span className={styles.brandSub}>Content admin</span>
          </span>
        </Link>
        <div className={styles.account}>
          <span className={styles.email} title={email ?? undefined}>
            {email ?? "Not connected"}
          </span>
          <form action={logoutAction}>
            <button type="submit" className={`${controls.button} ${controls.ghost}`}>
              Sign out
            </button>
          </form>
        </div>
      </header>

      <nav id="sidebar" className={styles.sidebar} aria-label="Main">
        <div className={styles.groups}>
          {groups.map((group) => (
            <NavList key={group.label ?? "content"} group={group} />
          ))}
        </div>
        <a href={publicSiteUrl} className={styles.external} target="_blank" rel="noreferrer">
          Open public site <span aria-hidden="true">↗</span>
          <span className="visually-hidden">(opens in a new tab)</span>
        </a>
      </nav>

      <div className={styles.backdrop} onClick={onCloseNav} aria-hidden="true" />

      <main id="main" className={styles.main} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
