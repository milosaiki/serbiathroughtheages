import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER, SESSION_COOKIE, loginPath } from "@/services/session/cookie";

/**
 * Cheap gate: no session cookie → /login?next=…. The api's 401 is the real check.
 * Also forwards the current path so server code can build `next=` after a 401.
 */
export function proxy(request: NextRequest) {
  const path = `${request.nextUrl.pathname}${request.nextUrl.search}`;

  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL(loginPath(path, false), request.url));
  }

  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!login|session/|_next/|__nextjs|favicon.ico|robots.txt).*)"],
};
