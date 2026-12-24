export const SOURCE_NAMES = ["reddit", "hackernews", "playwright"] as const;

export type SourceName = (typeof SOURCE_NAMES)[number];

export type WatchlistQuery = {
  id: string;
  brandName: string;
  officialDomains: string[];
  keywords: string[];
};

export type FetchedMention = {
  source: SourceName;
  externalId: string;
  url: string;
  title: string | null;
  body: string | null;
  author: string | null;
};

export interface SourceAdapter {
  readonly source: SourceName;
  fetchMentions(watchlist: WatchlistQuery): Promise<FetchedMention[]>;
}
