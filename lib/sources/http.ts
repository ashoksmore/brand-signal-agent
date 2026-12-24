export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
export const SOURCE_USER_AGENT =
  "brand-signal-agent/0.1 (public mention scan; +https://localhost)";

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: {
      Accept: "application/json, application/rss+xml, text/xml;q=0.9, */*;q=0.8",
      "User-Agent": SOURCE_USER_AGENT,
      ...init.headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export function buildSearchQuery(watchlist: {
  brandName: string;
  keywords: string[];
}): string {
  const terms = [watchlist.brandName, ...watchlist.keywords]
    .map((term) => term.trim())
    .filter(Boolean);

  return [...new Set(terms)].join(" ");
}
