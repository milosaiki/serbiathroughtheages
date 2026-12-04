"use server";

import { redirect } from "next/navigation";
import { type AuthSession, type LoginInput, loginSchema } from "@srb/contracts";
import type { LoginState } from "@/types/form";
import { login } from "@/services/auth";
import { ApiRequestError, describeApiError } from "@/services/api/errors";
import { friendlyError, toFieldErrors, zodToFieldIssues } from "@/services/forms/issues";
import { clearSession, startSession } from "@/services/session/session";
import { safeNextPath } from "@/services/session/cookie";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

function loginFailureMessage(error: ApiRequestError): string {
  if (error.status === 401) {
    return "Invalid email or password.";
  }

  if (error.status === 429) {
    return "Too many sign-in attempts. Wait a minute, then try again.";
  }

  return describeApiError(error);
}

type Attempt = { ok: true; session: AuthSession } | { ok: false; message: string };

async function attemptLogin(input: LoginInput): Promise<Attempt> {
  try {
    return { ok: true, session: await login(input) };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      return { ok: false, message: loginFailureMessage(error) };
    }

    throw error;
  }
}

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = field(formData, "email").trim();
  const next = safeNextPath(field(formData, "next"));
  const parsed = loginSchema.safeParse({ email, password: field(formData, "password") }, { error: friendlyError });

  if (!parsed.success) {
    return { status: "error", message: "Check the highlighted fields.", fieldErrors: toFieldErrors(zodToFieldIssues(parsed.error.issues)), email };
  }

  const attempt = await attemptLogin(parsed.data);

  if (!attempt.ok) {
    return { status: "error", message: attempt.message, fieldErrors: {}, email };
  }

  await startSession(attempt.session);
  redirect(next);
}

export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/login");
}
