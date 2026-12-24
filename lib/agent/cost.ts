import { HAIKU_MODEL, SONNET_MODEL, type AgentModel } from "@/lib/agent/models";

const PRICE_PER_MILLION: Record<
  AgentModel,
  { input: number; output: number }
> = {
  [HAIKU_MODEL]: { input: 0.1, output: 0.5 },
  [SONNET_MODEL]: { input: 2, output: 10 },
};

export function calculateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const prices =
    model === SONNET_MODEL
      ? PRICE_PER_MILLION[SONNET_MODEL]
      : PRICE_PER_MILLION[HAIKU_MODEL];

  const cost =
    (inputTokens / 1_000_000) * prices.input +
    (outputTokens / 1_000_000) * prices.output;

  return Number(cost.toFixed(8));
}
