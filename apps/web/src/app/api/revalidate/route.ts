import { revalidateTag } from "next/cache";
import { REVALIDATE_SECRET_HEADER } from "@srb/contracts";
import { revalidateSecret } from "@/services/config/serverConfig";
import { handleRevalidate, type KnownTag } from "@/services/revalidate/revalidateService";

// Webhook called by the api after every admin write. See docs/api-contract.md.

function expireNow(tag: KnownTag): void {
  // Webhooks can't use updateTag; { expire: 0 } makes the next request a blocking miss instead of serving stale content.
  revalidateTag(tag, { expire: 0 });
}

export async function POST(request: Request): Promise<Response> {
  const result = handleRevalidate({
    expectedSecret: revalidateSecret(),
    providedSecret: request.headers.get(REVALIDATE_SECRET_HEADER),
    rawBody: await request.text(),
    revalidate: expireNow,
  });

  return Response.json(result.body, { status: result.status });
}
