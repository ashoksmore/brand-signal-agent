import { describe, expect, it } from "vitest";
import { scanWatchlist, type MentionInsert, type MentionStore } from "@/lib/scan";
import type { FetchedMention, SourceAdapter } from "@/lib/sources/types";
import type { Watchlist } from "@/lib/db/schema";

const watchlist: Watchlist = {
  id: "11111111-1111-4111-8111-111111111111",
  brandName: "Acme",
  officialDomains: ["acme.com"],
  keywords: ["acme login"],
  createdAt: new Date("2026-12-23T00:00:00.000Z"),
};

const mention: FetchedMention = {
  source: "reddit",
  externalId: "t3_abc",
  url: "https://www.reddit.com/r/acme/comments/abc/login",
  title: "Acme login is down",
  body: "Cannot sign in",
  author: "alice",
};

function createMemoryStore(): MentionStore & { hashes: Set<string> } {
  const hashes = new Set<string>();

  return {
    hashes,
    async getWatchlist(id) {
      return id === watchlist.id ? watchlist : null;
    },
    async insertMentions(rows: MentionInsert[]) {
      let inserted = 0;
      for (const row of rows) {
        if (!hashes.has(row.contentHash)) {
          hashes.add(row.contentHash);
          inserted += 1;
        }
      }
      return inserted;
    },
  };
}

function createStaticAdapter(
  source: FetchedMention["source"],
  mentions: FetchedMention[],
): SourceAdapter {
  return {
    source,
    async fetchMentions() {
      return mentions;
    },
  };
}

describe("scanWatchlist deduplication", () => {
  it("inserts fetched mentions on the first scan and 0 duplicates on repeat", async () => {
    const store = createMemoryStore();
    const adapters = [
      createStaticAdapter("reddit", [mention]),
      createStaticAdapter("hackernews", [
        {
          source: "hackernews",
          externalId: "42",
          url: "https://news.ycombinator.com/item?id=42",
          title: "Acme on HN",
          body: null,
          author: "carol",
        },
      ]),
    ];

    const first = await scanWatchlist(watchlist.id, { adapters, store });
    const second = await scanWatchlist(watchlist.id, { adapters, store });

    expect(first).toEqual({
      watchlistId: watchlist.id,
      fetched: 2,
      inserted: 2,
      duplicates: 0,
    });
    expect(second).toEqual({
      watchlistId: watchlist.id,
      fetched: 2,
      inserted: 0,
      duplicates: 2,
    });
    expect(store.hashes.size).toBe(2);
  });

  it("deduplicates identical content hashes within a single scan", async () => {
    const store = createMemoryStore();
    const adapters = [createStaticAdapter("reddit", [mention, mention])];

    const result = await scanWatchlist(watchlist.id, { adapters, store });

    expect(result.inserted).toBe(1);
    expect(store.hashes.size).toBe(1);
  });
});
