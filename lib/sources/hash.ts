import { createHash } from "node:crypto";
import type { FetchedMention } from "@/lib/sources/types";

export function hashMentionContent(
  watchlistId: string,
  mention: Pick<FetchedMention, "source" | "externalId" | "url">,
): string {
  return createHash("sha256")
    .update(
      [watchlistId, mention.source, mention.externalId, mention.url].join("\n"),
    )
    .digest("hex");
}
