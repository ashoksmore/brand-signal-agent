import { DatabaseConfigError } from "@/lib/db";
import { listUntriagedMentionIds } from "@/lib/inbox";
import { parseWatchlistIdQuery } from "@/lib/inbox-input";

export async function GET(request: Request) {
  const parsed = parseWatchlistIdQuery(
    new URL(request.url).searchParams.get("watchlistId"),
  );
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const mentionIds = await listUntriagedMentionIds(parsed.data);
    return Response.json({ mentionIds });
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    console.error("Failed to list untriaged mentions", error);
    return Response.json(
      { error: "Failed to list untriaged mentions" },
      { status: 500 },
    );
  }
}
