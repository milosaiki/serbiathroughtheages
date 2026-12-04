"use client";

import NotFoundView from "@/ui/notFound/NotFound";
import { useRouteLocale } from "@/hooks/useRouteLocale";

// A notFound() from a page inside the localized layout (an unknown battle, dynasty or person).
// URLs that match no route at all get app/global-not-found.tsx instead.
export default function NotFound() {
  return <NotFoundView locale={useRouteLocale()} />;
}
