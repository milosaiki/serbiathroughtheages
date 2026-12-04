import "server-only";
import type { AdminIdentity, AuthSession, LoginInput } from "@srb/contracts";
import { apiJson } from "@/services/api/client";

export function login(input: LoginInput): Promise<AuthSession> {
  return apiJson<AuthSession>("/auth/login", { method: "POST", body: input, auth: false });
}

export function getMe(): Promise<AdminIdentity> {
  return apiJson<AdminIdentity>("/auth/me");
}
