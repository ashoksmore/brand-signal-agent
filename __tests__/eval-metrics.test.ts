import { describe, expect, it } from "vitest";
import {
  computeEvalMetrics,
  formatEvalMarkdownTable,
  percentile,
} from "@/lib/eval/metrics";

describe("computeEvalMetrics", () => {
  it("computes macro precision, recall, schema pass rate, p95, and cost", () => {
    const metrics = computeEvalMetrics([
      {
        expectedCategory: "brand_abuse",
        predictedCategory: "brand_abuse",
        schemaPassed: true,
        latencyMs: 100,
        costUsd: 0.01,
      },
      {
        expectedCategory: "bug_report",
        predictedCategory: "noise",
        schemaPassed: true,
        latencyMs: 200,
        costUsd: 0.02,
      },
      {
        expectedCategory: "buying_intent",
        predictedCategory: "buying_intent",
        schemaPassed: false,
        latencyMs: 300,
        costUsd: 0.03,
      },
      {
        expectedCategory: "noise",
        predictedCategory: "noise",
        schemaPassed: true,
        latencyMs: 400,
        costUsd: 0.04,
      },
    ]);

    expect(metrics.totalCases).toBe(4);
    expect(metrics.precision).toBe(0.625);
    expect(metrics.recall).toBe(0.75);
    expect(metrics.schemaPassRate).toBe(0.75);
    expect(metrics.p95LatencyMs).toBe(400);
    expect(metrics.costPer100).toBe(2.5);
  });
});

describe("percentile", () => {
  it("returns the nearest-rank p95 value", () => {
    expect(percentile([10, 20, 30, 40, 50], 95)).toBe(50);
  });
});

describe("formatEvalMarkdownTable", () => {
  it("prints the README evaluation columns", () => {
    const table = formatEvalMarkdownTable({
      promptVersion: "v1",
      metrics: {
        totalCases: 60,
        precision: 0.9,
        recall: 0.8,
        schemaPassRate: 1,
        p95LatencyMs: 1200,
        costPer100: 0.42,
      },
    });

    expect(table).toContain(
      "| Prompt Version | Precision | Recall | Schema Pass Rate | p95 Latency | Cost / 100 Mentions |",
    );
    expect(table).toContain("| v1 | 0.9000 | 0.8000 | 1.0000 | 1200 ms | $0.420000 |");
  });
});
