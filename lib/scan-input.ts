import { z } from "zod";

export const scanWatchlistSchema = z.object({
  watchlistId: z
    .string({ error: "watchlistId is required" })
    .uuid("watchlistId must be a UUID"),
});

export function parseScanWatchlistInput(input: unknown):
  | { success: true; data: { watchlistId: string } }
  | { success: false; error: string } {
  const parsed = scanWatchlistSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid scan payload",
    };
  }

  return { success: true, data: parsed.data };
}
