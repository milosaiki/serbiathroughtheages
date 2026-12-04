import type { Metadata } from "next";
import Login from "@/components/login/Login";
import { safeNextPath } from "@/services/session/cookie";

export const metadata: Metadata = { title: "Sign in" };

type LoginPageProps = { searchParams: Promise<{ next?: string | string[]; expired?: string | string[] }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next, expired } = await searchParams;

  return <Login next={safeNextPath(next)} expired={expired === "1"} />;
}
