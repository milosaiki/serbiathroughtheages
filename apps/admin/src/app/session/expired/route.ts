import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, loginPath } from "@/services/session/cookie";

/** Server Components can't delete cookies, so a 401 during render lands here to clear the session. */
export function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next");
  const response = NextResponse.redirect(new URL(loginPath(next, true), request.url));

  response.cookies.delete(SESSION_COOKIE);
  return response;
}
