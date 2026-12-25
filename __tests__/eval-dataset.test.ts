import { describe, expect, it } from "vitest";
import { loadEvalDataset } from "@/lib/eval/dataset";

describe("eval dataset", () => {
  it("loads 60 labeled cases across the four triage categories", () => {
    const dataset = loadEvalDataset();
    const counts = dataset.cases.reduce<Record<string, number>>((acc, item) => {
      acc[item.expectedCategory] = (acc[item.expectedCategory] ?? 0) + 1;
      return acc;
    }, {});

    expect(dataset.cases).toHaveLength(60);
    expect(counts).toEqual({
      brand_abuse: 15,
      bug_report: 15,
      buying_intent: 15,
      noise: 15,
    });
  });

  it("includes tricky noise such as sarcasm and legitimate resellers", () => {
    const dataset = loadEvalDataset();
    const notes = dataset.cases
      .filter((item) => item.expectedCategory === "noise")
      .map((item) => item.notes ?? "")
      .join(" ")
      .toLowerCase();

    expect(notes).toContain("sarcasm");
    expect(notes).toContain("reseller");
  });
});
