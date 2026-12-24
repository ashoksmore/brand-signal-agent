import { z } from "zod";

export const triageOutputSchema = z.object({
  category: z.enum(["brand_abuse", "bug_report", "buying_intent", "noise"]),
  severity: z.enum(["low", "medium", "high"]),
  confidence: z.number().min(0).max(1),
  evidence_quote: z.string(),
  reasoning: z.string(),
  draft_action: z.string(),
});

export type TriageOutput = z.infer<typeof triageOutputSchema>;

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found");
  }

  return JSON.parse(candidate.slice(start, end + 1)) as unknown;
}

export function parseTriageOutput(text: string):
  | { success: true; data: TriageOutput }
  | { success: false; error: string } {
  try {
    const parsed = triageOutputSchema.safeParse(extractJsonObject(text));
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid triage output",
      };
    }

    return { success: true, data: parsed.data };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Malformed JSON",
    };
  }
}

export const MANUAL_REVIEW_OUTPUT: TriageOutput = {
  category: "noise",
  severity: "low",
  confidence: 0,
  evidence_quote: "",
  reasoning: "Malformed agent output after 1 retry; flagged for manual review.",
  draft_action: "Manual review required",
};
