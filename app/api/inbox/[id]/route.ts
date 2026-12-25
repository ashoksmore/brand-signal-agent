import { DatabaseConfigError } from "@/lib/db";
import { reviewTriageItem, TriageItemNotFoundError } from "@/lib/inbox";
import { parseReviewTriageInput, parseTriageItemId } from "@/lib/inbox-input";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const parsedId = parseTriageItemId(id);
  if (!parsedId.success) {
    return Response.json({ error: parsedId.error }, { status: 400 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const parsed = parseReviewTriageInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const item = await reviewTriageItem(parsedId.data, parsed.data);
    return Response.json({ item });
  } catch (error) {
    if (error instanceof DatabaseConfigError) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    if (error instanceof TriageItemNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to review triage item", error);
    return Response.json(
      { error: "Failed to review triage item" },
      { status: 500 },
    );
  }
}
