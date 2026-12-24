import { describe, expect, it } from "vitest";
import { calculateCostUsd } from "@/lib/agent/cost";
import { HAIKU_MODEL, SONNET_MODEL } from "@/lib/agent/models";

describe("calculateCostUsd", () => {
  it("prices Haiku input and output tokens", () => {
    expect(calculateCostUsd(HAIKU_MODEL, 1_000_000, 1_000_000)).toBe(0.6);
    expect(calculateCostUsd(HAIKU_MODEL, 2_000, 500)).toBe(0.00045);
  });

  it("prices Sonnet input and output tokens", () => {
    expect(calculateCostUsd(SONNET_MODEL, 1_000_000, 1_000_000)).toBe(12);
    expect(calculateCostUsd(SONNET_MODEL, 1_000, 200)).toBe(0.004);
  });
});
