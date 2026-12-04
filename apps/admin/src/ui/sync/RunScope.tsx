import Link from "next/link";
import type { RunScopeView } from "@/types/sync";

// The entity id is untrusted text; the href comes from `editHref`.

/** What a run covered: "All sources", or the record it was started from, linking to its edit page. */
export default function RunScope({ scope }: { scope: RunScopeView }) {
  if (scope.kind === "full" || !scope.href) {
    return <span>{scope.text}</span>;
  }

  return <Link href={scope.href}>{scope.text}</Link>;
}
