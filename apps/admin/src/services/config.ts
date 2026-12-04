import "server-only";

// The only module that reads process.env.

function readUrl(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  const url = value && value.length > 0 ? value : fallback;

  return url.replace(/\/+$/, "");
}

export const config = {
  apiUrl: readUrl("API_URL", "http://localhost:4000"),
  publicSiteUrl: readUrl("PUBLIC_SITE_URL", "http://localhost:3000"),
  secureCookies: process.env.NODE_ENV === "production",
  requestTimeoutMs: 10_000,
} as const;
