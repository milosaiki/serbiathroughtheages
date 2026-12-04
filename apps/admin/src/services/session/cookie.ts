// Pure session-cookie helpers, safe to import from proxy.ts and tests.

export const SESSION_COOKIE = "srb_admin_session";

/** Request header set by proxy.ts so server code knows the current path (for `next=`). */
export const PATH_HEADER = "x-admin-path";

/** Seconds until `expiresAt` (ISO 8601), never negative. Falls back to 8 h on an unparseable timestamp. */
export function maxAgeFrom(expiresAt: string, now: number = Date.now()): number {
  const expires = Date.parse(expiresAt);

  if (Number.isNaN(expires)) {
    return 8 * 60 * 60;
  }

  return Math.max(0, Math.floor((expires - now) / 1000));
}

const BLOCKED_NEXT = ["/login", "/session"];

/** Only same-origin absolute paths are allowed as a post-login redirect target. */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") {
    return "/";
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }

  if (BLOCKED_NEXT.some((prefix) => value === prefix || value.startsWith(`${prefix}/`) || value.startsWith(`${prefix}?`))) {
    return "/";
  }

  return value;
}

export function loginPath(next: string | null, expired: boolean): string {
  const params = new URLSearchParams();
  const target = safeNextPath(next);

  if (target !== "/") {
    params.set("next", target);
  }

  if (expired) {
    params.set("expired", "1");
  }

  const query = params.toString();

  return query.length > 0 ? `/login?${query}` : "/login";
}
