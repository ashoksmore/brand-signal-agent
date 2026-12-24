import type {
  FetchedMention,
  SourceAdapter,
  WatchlistQuery,
} from "@/lib/sources/types";

export const PLAYWRIGHT_TIMEOUT_MS = 10_000;
export const PLAYWRIGHT_MAX_CHARS = 8_000;

export type FetchedPage = {
  url: string;
  title: string | null;
  text: string;
};

export type PageFetcher = (url: string) => Promise<FetchedPage>;

export function toPublicHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function capText(value: string, maxChars = PLAYWRIGHT_MAX_CHARS): string {
  if (value.length <= maxChars) {
    return value;
  }

  return value.slice(0, maxChars);
}

export async function fetchPublicPage(url: string): Promise<FetchedPage> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(PLAYWRIGHT_TIMEOUT_MS);
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: PLAYWRIGHT_TIMEOUT_MS,
    });

    const title = (await page.title()) || null;
    const text = capText((await page.locator("body").innerText()) ?? "");

    return { url, title, text };
  } finally {
    await browser.close();
  }
}

export class PlaywrightAdapter implements SourceAdapter {
  readonly source = "playwright" as const;

  constructor(private readonly fetchPage: PageFetcher = fetchPublicPage) {}

  async fetchMentions(watchlist: WatchlistQuery): Promise<FetchedMention[]> {
    const urls = [
      ...new Set(
        watchlist.officialDomains
          .map((domain) => toPublicHttpUrl(domain))
          .filter((url): url is string => url !== null),
      ),
    ];

    const mentions: FetchedMention[] = [];

    for (const url of urls) {
      try {
        const page = await this.fetchPage(url);
        mentions.push({
          source: "playwright",
          externalId: page.url,
          url: page.url,
          title: page.title,
          body: capText(page.text),
          author: null,
        });
      } catch {
        // Skip pages that time out or fail; other sources still scan.
      }
    }

    return mentions;
  }
}
