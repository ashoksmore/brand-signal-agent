import { AnthropicConfigError } from "@/lib/agent/client";
import { MentionNotFoundError, triageMention } from "@/lib/agent/triage";
import { DatabaseConfigError } from "@/lib/db";
import { parseTriageMentionInput } from "@/lib/triage-input";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const parsed = parseTriageMentionInput(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await triageMention(parsed.data.mentionId);
    return Response.json(result);
  } catch (error) {
    if (error instanceof DatabaseConfigError || error instanceof AnthropicConfigError) {
      return Response.json({ error: error.message }, { status: 503 });
    }

    if (error instanceof MentionNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to triage mention", error);
    return Response.json({ error: "Failed to triage mention" }, { status: 500 });
  }
}
