import { getDb } from "@/lib/db";
import { evalRuns } from "@/lib/db/schema";
import type { EvalMetrics } from "@/lib/eval/metrics";

export async function saveEvalRun(options: {
  promptVersion: string;
  model: string;
  metrics: EvalMetrics;
}): Promise<void> {
  const db = getDb();
  await db.insert(evalRuns).values({
    promptVersion: options.promptVersion,
    model: options.model,
    totalCases: options.metrics.totalCases,
    precision: options.metrics.precision,
    recall: options.metrics.recall,
    schemaPassRate: options.metrics.schemaPassRate,
    p95LatencyMs: options.metrics.p95LatencyMs,
    costPer100: options.metrics.costPer100,
  });
}
