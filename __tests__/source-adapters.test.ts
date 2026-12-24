import { afterEach, describe, expect, it, vi } from "vitest";
import { HackerNewsAdapter } from "@/lib/sources/hackernews";
import { PlaywrightAdapter } from "@/lib/sources/playwright";
import { parseRedditRss, RedditAdapter } from "@/lib/sources/reddit";
import type { WatchlistQuery } from "@/lib/sources/types";

const watchlist: WatchlistQuery = {
  id: "11111111-1111-4111-8111-111111111111",
  brandName: "Acme",
  officialDomains: ["acme.com"],
  keywords: ["acme login"],
};

describe("RedditAdapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps public Reddit JSON search results", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            children: [
              {
                data: {
                  name: "t3_abc",
                  title: "Acme login is down",
                  selftext: "Cannot sign in",
                  author: "alice",
                  permalink: "/r/acme/comments/abc/login",
                },
              },
            ],
          },
        }),
      }),
    );

    const mentions = await new RedditAdapter().fetchMentions(watchlist);

    expect(mentions).toEqual([
      {
        source: "reddit",
        externalId: "t3_abc",
        url: "https://www.reddit.com/r/acme/comments/abc/login",
        title: "Acme login is down",
        body: "Cannot sign in",
        author: "alice",
      },
    ]);
  });

  it("falls back to public Reddit RSS when JSON fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => `
          <feed>
            <entry>
              <id>t3_rss</id>
              <title>Acme outage</title>
              <link href="https://www.reddit.com/r/acme/comments/rss/outage" />
              <content>Status page is red</content>
              <author><name>bob</name></author>
            </entry>
          </feed>
        `,
      });

    vi.stubGlobal("fetch", fetchMock);

    const mentions = await new RedditAdapter().fetchMentions(watchlist);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mentions[0]?.externalId).toBe("t3_rss");
    expect(mentions[0]?.url).toContain("/r/acme/comments/rss/outage");
  });

  it("parses RSS items without a live network call", () => {
    const mentions = parseRedditRss(`
      <rss>
        <item>
          <guid>t3_item</guid>
          <title>Acme mention</title>
          <link>https://www.reddit.com/r/all/comments/item</link>
          <description>Public RSS body</description>
        </item>
      </rss>
    `);

    expect(mentions).toHaveLength(1);
    expect(mentions[0]?.title).toBe("Acme mention");
  });
});

describe("HackerNewsAdapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps Algolia search hits", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          hits: [
            {
              objectID: "42",
              title: "Acme raises a round",
              url: "https://example.com/acme",
              author: "carol",
              story_text: "Public HN story",
            },
          ],
        }),
      }),
    );

    const mentions = await new HackerNewsAdapter().fetchMentions(watchlist);

    expect(mentions).toEqual([
      {
        source: "hackernews",
        externalId: "42",
        url: "https://example.com/acme",
        title: "Acme raises a round",
        body: "Public HN story",
        author: "carol",
      },
    ]);
  });
});

describe("PlaywrightAdapter", () => {
  it("fetches official domains through a mocked page fetcher and caps text", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      url: "https://acme.com/",
      title: "Acme",
      text: "x".repeat(20),
    });

    const mentions = await new PlaywrightAdapter(fetchPage).fetchMentions(
      watchlist,
    );

    expect(fetchPage).toHaveBeenCalledWith("https://acme.com/");
    expect(mentions).toEqual([
      {
        source: "playwright",
        externalId: "https://acme.com/",
        url: "https://acme.com/",
        title: "Acme",
        body: "x".repeat(20),
        author: null,
      },
    ]);
  });
});
