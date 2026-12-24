import { HackerNewsAdapter } from "@/lib/sources/hackernews";
import { PlaywrightAdapter } from "@/lib/sources/playwright";
import { RedditAdapter } from "@/lib/sources/reddit";
import type { SourceAdapter } from "@/lib/sources/types";

export type { FetchedMention, SourceAdapter, SourceName, WatchlistQuery } from "@/lib/sources/types";
export { SOURCE_NAMES } from "@/lib/sources/types";
export { hashMentionContent } from "@/lib/sources/hash";
export { HackerNewsAdapter } from "@/lib/sources/hackernews";
export { PlaywrightAdapter } from "@/lib/sources/playwright";
export { RedditAdapter } from "@/lib/sources/reddit";

export function createDefaultAdapters(): SourceAdapter[] {
  return [new RedditAdapter(), new HackerNewsAdapter(), new PlaywrightAdapter()];
}
