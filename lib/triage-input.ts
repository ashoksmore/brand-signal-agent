import { z } from "zod";

export const triageMentionSchema = z.object({
  mentionId: z
    .string({ error: "mentionId is required" })
    .uuid("mentionId must be a UUID"),
});

export function parseTriageMentionInput(input: unknown):
  | { success: true; data: { mentionId: string } }
  | { success: false; error: string } {
  const parsed = triageMentionSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid triage payload",
    };
  }

  return { success: true, data: parsed.data };
}
