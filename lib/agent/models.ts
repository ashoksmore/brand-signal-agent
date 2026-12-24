export const HAIKU_MODEL = "claude-haiku-5-5";
export const SONNET_MODEL = "claude-sonnet-5-6";

export const MAX_TOOL_CALLS = 3;
export const MAX_JSON_RETRIES = 1;
export const ESCALATION_CONFIDENCE = 0.75;

export type AgentModel = typeof HAIKU_MODEL | typeof SONNET_MODEL;

export function shouldEscalate(result: {
  confidence: number;
  severity: "low" | "medium" | "high";
}): boolean {
  return result.confidence < ESCALATION_CONFIDENCE || result.severity === "high";
}
