import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  rawMentions,
  triageItems,
  watchlists,
} from "@/lib/db/schema";
import {
  capText,
  fetchPublicPage,
  PLAYWRIGHT_MAX_CHARS,
  PLAYWRIGHT_TIMEOUT_MS,
  toPublicHttpUrl,
} from "@/lib/sources/playwright";

export const TOOL_NAMES = [
  "fetch_page_context",
  "check_domain_authenticity",
  "search_prior_incidents",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

export type ToolRuntime = {
  fetchPageContext(url: string): Promise<unknown>;
  checkDomainAuthenticity(url: string, watchlistId: string): Promise<unknown>;
  searchPriorIncidents(watchlistId: string, query: string): Promise<unknown>;
};

export const AGENT_TOOLS = [
  {
    name: "fetch_page_context",
    description:
      "Fetch a public page with a timeout and character cap. Use for extra context around a mention URL.",
    input_schema: {
      type: "object" as const,
      properties: {
        url: { type: "string", description: "Public http(s) URL to fetch" },
      },
      required: ["url"],
    },
  },
  {
    name: "check_domain_authenticity",
    description:
      "Deterministically check whether a URL belongs to an official watchlist domain or looks like a lookalike.",
    input_schema: {
      type: "object" as const,
      properties: {
        url: { type: "string" },
        watchlist_id: { type: "string" },
      },
      required: ["url", "watchlist_id"],
    },
  },
  {
    name: "search_prior_incidents",
    description:
      "Look up prior triage incidents for this watchlist to avoid duplicate escalations.",
    input_schema: {
      type: "object" as const,
      properties: {
        watchlist_id: { type: "string" },
        query: { type: "string" },
      },
      required: ["watchlist_id", "query"],
    },
  },
];

export function hostnameFromUrl(url: string): string | null {
  const publicUrl = toPublicHttpUrl(url);
  if (!publicUrl) {
    return null;
  }

  try {
    return new URL(publicUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

export function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () => Array<number>(cols).fill(0));

  for (let i = 0; i < rows; i += 1) {
    matrix[i]![0] = i;
  }
  for (let j = 0; j < cols; j += 1) {
    matrix[0]![j] = j;
  }

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }

  return matrix[a.length]![b.length]!;
}

export function isOfficialHost(host: string, officialDomains: string[]): boolean {
  return officialDomains.some((domain) => {
    const official = normalizeDomain(domain);
    return host === official || host.endsWith(`.${official}`);
  });
}

export function isLookalikeHost(
  host: string,
  officialDomains: string[],
  brandName: string,
): boolean {
  if (isOfficialHost(host, officialDomains)) {
    return false;
  }

  const brand = brandName.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const hostLabel = host.split(".")[0] ?? host;

  return officialDomains.some((domain) => {
    const official = normalizeDomain(domain);
    const officialLabel = official.split(".")[0] ?? official;
    const distance = levenshtein(hostLabel, officialLabel);
    const containsBrand = brand.length >= 3 && host.includes(brand);
    return (distance > 0 && distance <= 2) || (containsBrand && host !== official);
  });
}

export async function fetchPageContext(url: string): Promise<{
  url: string;
  title: string | null;
  text: string;
  timeoutMs: number;
  maxChars: number;
}> {
  const publicUrl = toPublicHttpUrl(url);
  if (!publicUrl) {
    throw new Error("Only public http(s) URLs can be fetched");
  }

  const page = await fetchPublicPage(publicUrl);
  return {
    url: page.url,
    title: page.title,
    text: capText(page.text, PLAYWRIGHT_MAX_CHARS),
    timeoutMs: PLAYWRIGHT_TIMEOUT_MS,
    maxChars: PLAYWRIGHT_MAX_CHARS,
  };
}

export async function checkDomainAuthenticity(
  url: string,
  watchlistId: string,
): Promise<{
  url: string;
  host: string | null;
  authentic: boolean;
  lookalike: boolean;
  officialDomains: string[];
}> {
  const db = getDb();
  const [watchlist] = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .limit(1);

  if (!watchlist) {
    throw new Error(`Watchlist ${watchlistId} was not found`);
  }

  const host = hostnameFromUrl(url);
  const authentic = host ? isOfficialHost(host, watchlist.officialDomains) : false;
  const lookalike = host
    ? isLookalikeHost(host, watchlist.officialDomains, watchlist.brandName)
    : false;

  return {
    url,
    host,
    authentic,
    lookalike,
    officialDomains: watchlist.officialDomains,
  };
}

export async function searchPriorIncidents(
  watchlistId: string,
  query: string,
): Promise<{
  query: string;
  matches: Array<{
    triageItemId: string;
    category: string;
    severity: string;
    status: string;
    evidenceQuote: string | null;
    url: string;
  }>;
}> {
  const db = getDb();
  const pattern = `%${query.trim()}%`;
  const rows = await db
    .select({
      triageItemId: triageItems.id,
      category: triageItems.category,
      severity: triageItems.severity,
      status: triageItems.status,
      evidenceQuote: triageItems.evidenceQuote,
      url: rawMentions.url,
    })
    .from(triageItems)
    .innerJoin(rawMentions, eq(triageItems.mentionId, rawMentions.id))
    .where(
      and(
        eq(rawMentions.watchlistId, watchlistId),
        or(
          ilike(rawMentions.title, pattern),
          ilike(rawMentions.body, pattern),
          ilike(triageItems.evidenceQuote, pattern),
          ilike(triageItems.reasoning, pattern),
        ),
      ),
    )
    .orderBy(desc(rawMentions.fetchedAt))
    .limit(5);

  return { query, matches: rows };
}

export function createDefaultToolRuntime(): ToolRuntime {
  return {
    fetchPageContext,
    checkDomainAuthenticity,
    searchPriorIncidents,
  };
}

function readString(input: unknown, key: string): string {
  if (!input || typeof input !== "object" || !(key in input)) {
    throw new Error(`Missing tool argument: ${key}`);
  }

  const value = (input as Record<string, unknown>)[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Invalid tool argument: ${key}`);
  }

  return value;
}

export async function executeTool(
  name: string,
  input: unknown,
  runtime: ToolRuntime,
): Promise<unknown> {
  if (name === "fetch_page_context") {
    return runtime.fetchPageContext(readString(input, "url"));
  }

  if (name === "check_domain_authenticity") {
    return runtime.checkDomainAuthenticity(
      readString(input, "url"),
      readString(input, "watchlist_id"),
    );
  }

  if (name === "search_prior_incidents") {
    return runtime.searchPriorIncidents(
      readString(input, "watchlist_id"),
      readString(input, "query"),
    );
  }

  throw new Error(`Unknown tool: ${name}`);
}
