import { DatabaseConfigError } from "@/lib/db";
import { listInboxItems } from "@/lib/inbox";
import { parseInboxQuery } from "@/lib/inbox-input";

export async function GET(request: Request) {
  const parsed = parseInboxQuery(new URL(request.url).searchParams);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const items = await listInboxItems(parsed.data);
    return Response.json({ items });
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    console.error("Failed to list inbox items", error);
    return Response.json({ error: "Failed to list inbox items" }, { status: 500 });
  }
}
