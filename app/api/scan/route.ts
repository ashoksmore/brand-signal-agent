import { DatabaseConfigError } from "@/lib/db";
import { parseScanWatchlistInput } from "@/lib/scan-input";
import { scanWatchlist, WatchlistNotFoundError } from "@/lib/scan";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const parsed = parseScanWatchlistInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await scanWatchlist(parsed.data.watchlistId);
    return Response.json(result);
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    if (error instanceof WatchlistNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to scan watchlist", error);
    return Response.json({ error: "Failed to scan watchlist" }, { status: 500 });
  }
}
