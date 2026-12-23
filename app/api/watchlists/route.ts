import { DatabaseConfigError } from "@/lib/db";
import { parseCreateWatchlistInput } from "@/lib/watchlist-input";
import { createWatchlist, listWatchlists } from "@/lib/watchlists";

function databaseErrorResponse(error: unknown): Response | null {
  if (error instanceof DatabaseConfigError) {
    return Response.json({ error: error.message }, { status: 503 });
  }

  return null;
}

export async function GET() {
  try {
    const items = await listWatchlists();
    return Response.json({ watchlists: items });
  } catch (error) {
    const configResponse = databaseErrorResponse(error);
    if (configResponse) {
      return configResponse;
    }

    console.error("Failed to list watchlists", error);
    return Response.json({ error: "Failed to list watchlists" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const parsed = parseCreateWatchlistInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const watchlist = await createWatchlist(parsed.data);
    return Response.json({ watchlist }, { status: 201 });
  } catch (error) {
    const configResponse = databaseErrorResponse(error);
    if (configResponse) {
      return configResponse;
    }

    console.error("Failed to create watchlist", error);
    return Response.json(
      { error: "Failed to create watchlist" },
      { status: 500 },
    );
  }
}
