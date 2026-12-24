import { buildSearchQuery, fetchWithTimeout } from "@/lib/sources/http";
import type {
  FetchedMention,
  SourceAdapter,
  WatchlistQuery,
} from "@/lib/sources/types";

type RedditChild = {
  data?: {
    id?: string;
    name?: string;
    title?: string;
    selftext?: string;
    author?: string;
    permalink?: string;
    url?: string;
  };
};

type RedditListing = {
  data?: {
    children?: RedditChild[];
  };
};

function redditSearchJsonUrl(query: string): string {
  const params = new URLSearchParams({
    q: query,
    sort: "new",
    limit: "25",
    restrict_sr: "0",
    type: "link",
  });
  return `https://www.reddit.com/search.json?${params.toString()}`;
}

function redditSearchRssUrl(query: string): string {
  const params = new URLSearchParams({
    q: query,
    sort: "new",
  });
  return `https://www.reddit.com/search.rss?${params.toString()}`;
}

function toAbsoluteRedditUrl(permalinkOrUrl: string): string {
  if (permalinkOrUrl.startsWith("http://") || permalinkOrUrl.startsWith("https://")) {
    return permalinkOrUrl;
  }

  return `https://www.reddit.com${permalinkOrUrl.startsWith("/") ? "" : "/"}${permalinkOrUrl}`;
}

function parseRedditJson(payload: RedditListing): FetchedMention[] {
  const children = payload.data?.children ?? [];

  return children.flatMap((child) => {
    const post = child.data;
    const externalId = post?.name ?? post?.id;
    const permalink = post?.permalink ?? post?.url;

    if (!externalId || !permalink) {
      return [];
    }

    return [
      {
        source: "reddit" as const,
        externalId,
        url: toAbsoluteRedditUrl(permalink),
        title: post?.title ?? null,
        body: post?.selftext || null,
        author: post?.author ?? null,
      },
    ];
  });
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function readTag(block: string, tag: string): string | null {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match?.[1] ? decodeXml(match[1]) : null;
}

export function parseRedditRss(xml: string): FetchedMention[] {
  const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];

  return entries.flatMap((entry, index) => {
    const title = readTag(entry, "title");
    const linkMatch =
      entry.match(/<link[^>]*href="([^"]+)"/i) ??
      entry.match(/<link>([\s\S]*?)<\/link>/i);
    const url = linkMatch?.[1] ? decodeXml(linkMatch[1]) : null;
    const externalId =
      readTag(entry, "id") ?? readTag(entry, "guid") ?? url ?? `rss-${index}`;
    const body = readTag(entry, "content") ?? readTag(entry, "description");
    const author =
      readTag(entry, "name") ??
      readTag(entry, "author") ??
      readTag(entry, "dc:creator");

    if (!url) {
      return [];
    }

    return [
      {
        source: "reddit" as const,
        externalId,
        url,
        title,
        body,
        author,
      },
    ];
  });
}

export class RedditAdapter implements SourceAdapter {
  readonly source = "reddit" as const;

  async fetchMentions(watchlist: WatchlistQuery): Promise<FetchedMention[]> {
    const query = buildSearchQuery(watchlist);
    if (!query) {
      return [];
    }

    try {
      const response = await fetchWithTimeout(redditSearchJsonUrl(query));
      if (response.ok) {
        const payload = (await response.json()) as RedditListing;
        return parseRedditJson(payload);
      }
    } catch {
      // Fall through to the public RSS feed.
    }

    const rssResponse = await fetchWithTimeout(redditSearchRssUrl(query), {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    });

    if (!rssResponse.ok) {
      throw new Error(`Reddit search failed with status ${rssResponse.status}`);
    }

    return parseRedditRss(await rssResponse.text());
  }
}
