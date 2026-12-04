"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { RESOURCES } from "@srb/contracts";
import { RESOURCE_META, listHref } from "@/services/resources/meta";
import ShellView, { type NavGroup, type NavItem } from "@/ui/shell/Shell";

type ShellProps = {
  email: string | null;
  /** Pending review-queue suggestions; null hides the badge (sync api missing or failing). */
  pendingTotal: number | null;
  publicSiteUrl: string;
  logoutAction: () => Promise<void>;
  children: ReactNode;
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

type NavLinkSpec = Omit<NavItem, "active">;

function pendingBadge(pendingTotal: number | null): NavItem["badge"] {
  if (pendingTotal === null || pendingTotal <= 0) {
    return null;
  }

  return { count: pendingTotal > 99 ? "99+" : String(pendingTotal), label: `${pendingTotal} pending` };
}

function withActive(pathname: string, links: NavLinkSpec[]): NavItem[] {
  return links.map((link) => ({ ...link, active: isActive(pathname, link.href) }));
}

function navGroups(pathname: string, pendingTotal: number | null): NavGroup[] {
  const content: NavLinkSpec[] = [{ href: "/", label: "Dashboard" }, ...RESOURCES.map((resource) => ({ href: listHref(resource), label: RESOURCE_META[resource].label }))];
  const sync: NavLinkSpec[] = [
    { href: "/sync", label: "Sync runs" },
    { href: "/suggestions", label: "Review queue", badge: pendingBadge(pendingTotal) },
    { href: "/sources", label: "Sources" },
  ];

  return [
    { label: null, items: withActive(pathname, content) },
    { label: "Wikipedia sync", items: withActive(pathname, sync) },
  ];
}

/** App chrome. On narrow screens the sidebar is a drawer that closes on navigation and on Escape. */
export default function Shell({ email, pendingTotal, publicSiteUrl, logoutAction, children }: ShellProps) {
  const pathname = usePathname();
  // The drawer is "open for a path": navigating anywhere else closes it without an effect.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const navOpen = openFor === pathname;
  const menuRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!navOpen) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      setOpenFor(null);
      menuRef.current?.focus();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  return (
    <ShellView
      email={email}
      publicSiteUrl={publicSiteUrl}
      logoutAction={logoutAction}
      groups={navGroups(pathname, pendingTotal)}
      navOpen={navOpen}
      onToggleNav={() => setOpenFor(navOpen ? null : pathname)}
      onCloseNav={() => setOpenFor(null)}
      menuRef={menuRef}
    >
      {children}
    </ShellView>
  );
}
