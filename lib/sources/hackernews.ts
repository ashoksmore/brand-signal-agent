import { buildSearchQuery, fetchWithTimeout } from "@/lib/sources/http";
import type {
  FetchedMention,
  SourceAdapter,
  WatchlistQuery,
} from "@/lib/sources/types";

type AlgoliaHit = {
  objectID?: string;
  title?: string;
  url?: string;
  author?: string;
  story_text?: string;
  comment_text?: string;
};

type AlgoliaResponse = {
  hits?: AlgoliaHit[];
};

function hnItemUrl(objectId: string): string {
  return `https://news.ycombinator.com/item?id=${objectId}`;
}

export class HackerNewsAdapter implements SourceAdapter {
  readonly source = "hackernews" as const;

  async fetchMentions(watchlist: WatchlistQuery): Promise<FetchedMention[]> {
    const query = buildSearchQuery(watchlist);
    if (!query) {
      return [];
    }

    const params = new URLSearchParams({
      query,
      tags: "story",
      hitsPerPage: "25",
    });
    const response = await fetchWithTimeout(
      `https://hn.algolia.com/api/v1/search?${params.toString()}`,
    );

    if (!response.ok) {
      throw new Error(`Hacker News search failed with status ${response.status}`);
    }

    const payload = (await response.json()) as AlgoliaResponse;

    return (payload.hits ?? []).flatMap((hit) => {
      if (!hit.objectID) {
        return [];
      }

      return [
        {
          source: "hackernews" as const,
          externalId: hit.objectID,
          url: hit.url || hnItemUrl(hit.objectID),
          title: hit.title ?? null,
          body: hit.story_text ?? hit.comment_text ?? null,
          author: hit.author ?? null,
        },
      ];
    });
  }
}
