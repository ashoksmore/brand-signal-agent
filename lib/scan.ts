import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { rawMentions, watchlists, type Watchlist } from "@/lib/db/schema";
import { createDefaultAdapters } from "@/lib/sources";
import { hashMentionContent } from "@/lib/sources/hash";
import type { FetchedMention, SourceAdapter } from "@/lib/sources/types";

export class WatchlistNotFoundError extends Error {
  constructor(watchlistId: string) {
    super(`Watchlist ${watchlistId} was not found`);
    this.name = "WatchlistNotFoundError";
  }
}

export type ScanResult = {
  watchlistId: string;
  fetched: number;
  inserted: number;
  duplicates: number;
};

export type MentionInsert = {
  watchlistId: string;
  source: string;
  externalId: string;
  url: string;
  contentHash: string;
  title: string | null;
  body: string | null;
  author: string | null;
};

export type MentionStore = {
  getWatchlist(id: string): Promise<Watchlist | null>;
  insertMentions(rows: MentionInsert[]): Promise<number>;
};

export function createDbMentionStore(): MentionStore {
  return {
    async getWatchlist(id) {
      const db = getDb();
      const [watchlist] = await db
        .select()
        .from(watchlists)
        .where(eq(watchlists.id, id))
        .limit(1);
      return watchlist ?? null;
    },

    async insertMentions(rows) {
      if (rows.length === 0) {
        return 0;
      }

      const db = getDb();
      const inserted = await db
        .insert(rawMentions)
        .values(rows)
        .onConflictDoNothing({ target: rawMentions.contentHash })
        .returning({ id: rawMentions.id });

      return inserted.length;
    },
  };
}

export function toMentionInserts(
  watchlistId: string,
  mentions: FetchedMention[],
): MentionInsert[] {
  const uniqueRows = new Map<string, MentionInsert>();

  for (const mention of mentions) {
    const contentHash = hashMentionContent(watchlistId, mention);
    if (!uniqueRows.has(contentHash)) {
      uniqueRows.set(contentHash, {
        watchlistId,
        source: mention.source,
        externalId: mention.externalId,
        url: mention.url,
        contentHash,
        title: mention.title,
        body: mention.body,
        author: mention.author,
      });
    }
  }

  return [...uniqueRows.values()];
}

export async function scanWatchlist(
  watchlistId: string,
  options: {
    adapters?: SourceAdapter[];
    store?: MentionStore;
  } = {},
): Promise<ScanResult> {
  const store = options.store ?? createDbMentionStore();
  const adapters = options.adapters ?? createDefaultAdapters();
  const watchlist = await store.getWatchlist(watchlistId);

  if (!watchlist) {
    throw new WatchlistNotFoundError(watchlistId);
  }

  const fetchedMentions = (
    await Promise.all(
      adapters.map(async (adapter) => {
        try {
          return await adapter.fetchMentions(watchlist);
        } catch (error) {
          console.error(`Scan adapter ${adapter.source} failed`, error);
          return [];
        }
      }),
    )
  ).flat();

  const rows = toMentionInserts(watchlistId, fetchedMentions);
  const inserted = await store.insertMentions(rows);

  return {
    watchlistId,
    fetched: fetchedMentions.length,
    inserted,
    duplicates: rows.length - inserted,
  };
}
