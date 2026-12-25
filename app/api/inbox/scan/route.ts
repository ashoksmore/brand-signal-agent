import { AnthropicConfigError } from "@/lib/agent/client";
import { DatabaseConfigError } from "@/lib/db";
import { runInboxScan } from "@/lib/inbox";
import { parseInboxScanInput } from "@/lib/inbox-input";
import { WatchlistNotFoundError } from "@/lib/scan";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const parsed = parseInboxScanInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await runInboxScan(parsed.data.watchlistId);
    return Response.json(result);
  } catch (error) {
    if (
      error instanceof DatabaseConfigError ||
      error instanceof AnthropicConfigError
    ) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    if (error instanceof WatchlistNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to run inbox scan", error);
    return Response.json({ error: "Failed to run inbox scan" }, { status: 500 });
  }
}
