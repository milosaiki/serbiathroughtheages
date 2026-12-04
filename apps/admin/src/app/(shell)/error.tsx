"use client";

import { ErrorState } from "@/ui/states/States";

function digestOf(error: unknown): string | undefined {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }

  return undefined;
}

export default function ShellError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState title="Couldn't load this page" message="Something failed while talking to the api. Try again, or come back in a moment." digest={digestOf(error)} onRetry={retry} />;
}
