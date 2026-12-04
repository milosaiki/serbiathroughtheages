import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AuthSession } from "@srb/contracts";
import { config } from "@/services/config";
import { PATH_HEADER, SESSION_COOKIE, loginPath, maxAgeFrom } from "@/services/session/cookie";

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();

  return store.get(SESSION_COOKIE)?.value ?? null;
}

/** Server Actions only: stores the JWT in an httpOnly cookie. */
export async function startSession(session: AuthSession): Promise<void> {
  const store = await cookies();

  store.set(SESSION_COOKIE, session.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: "/",
    maxAge: maxAgeFrom(session.expiresAt),
  });
}

/** Server Actions and Route Handlers only. */
export async function clearSession(): Promise<void> {
  const store = await cookies();

  store.delete(SESSION_COOKIE);
}

async function currentPath(): Promise<string | null> {
  const list = await headers();

  return list.get(PATH_HEADER);
}

async function tryClearSession(): Promise<boolean> {
  try {
    await clearSession();
    return true;
  } catch {
    // Server Components cannot modify cookies; the /session/expired route handler clears it instead.
    return false;
  }
}

/**
 * The api rejected our token (or there is none). Clears the cookie where possible and sends the
 * user to /login, keeping the current path as `next`.
 */
export async function endExpiredSession(): Promise<never> {
  const next = await currentPath();
  const cleared = await tryClearSession();

  if (cleared) {
    redirect(loginPath(next, true));
  }

  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  redirect(`/session/expired${query}`);
}
