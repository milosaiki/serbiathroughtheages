"use client";

import { ErrorState } from "@/ui/states/States";

function digestOf(error: unknown): string | undefined {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") {
    return error.digest;
  }

  return undefined;
}

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState title="Something went wrong" message="The admin couldn't render this page. The api may be unreachable." digest={digestOf(error)} onRetry={retry} />;
}
