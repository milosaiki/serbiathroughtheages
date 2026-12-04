import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_HEADER, localeOfPath, segmentOf } from "@/services/i18n/locales";

const DEFAULT_SEGMENT = segmentOf(DEFAULT_LOCALE);

/** The request headers plus the locale of the public URL, which global-not-found reads (it gets no params). */
function withLocale(request: NextRequest): { request: { headers: Headers } } {
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, localeOfPath(request.nextUrl.pathname));
  return { request: { headers } };
}

/**
 * Serbian Cyrillic is served at the unprefixed URLs: "/battles" is rewritten to the internal
 * "/cyr/battles" route. "/lat/..." and "/en/..." are routes of their own. The internal prefix is
 * never a public URL, so "/cyr/..." redirects to the unprefixed path.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (/^\/(lat|en)(\/|$)/.test(pathname)) {
    return NextResponse.next(withLocale(request));
  }

  const url = request.nextUrl.clone();

  if (new RegExp(`^/${DEFAULT_SEGMENT}(/|$)`).test(pathname)) {
    url.pathname = pathname.slice(DEFAULT_SEGMENT.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }

  url.pathname = `/${DEFAULT_SEGMENT}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, withLocale(request));
}

export const config = {
  // Everything but the api routes, Next internals and files (relief.jpg, icon.svg, robots.txt...).
  // `[.]`, not `\.`: Next drops the backslash when it compiles the matcher, and a bare `.` excludes every path.
  matcher: ["/((?!api/|_next/|.*[.][^/]+$).*)"],
};
