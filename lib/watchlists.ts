import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { watchlists, type Watchlist } from "@/lib/db/schema";
import type { parseCreateWatchlistInput } from "@/lib/watchlist-input";

type CreateWatchlistData = Extract<
  ReturnType<typeof parseCreateWatchlistInput>,
  { success: true }
>["data"];

export async function listWatchlists(): Promise<Watchlist[]> {
  const db = getDb();
  return db.select().from(watchlists).orderBy(desc(watchlists.createdAt));
}

export async function createWatchlist(
  data: CreateWatchlistData,
): Promise<Watchlist> {
  const db = getDb();
  const [created] = await db.insert(watchlists).values(data).returning();

  if (!created) {
    throw new Error("Failed to create watchlist");
  }

  return created;
}
