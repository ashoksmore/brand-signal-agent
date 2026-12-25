import { EVAL_CATEGORIES } from "@/lib/eval/dataset";

export type EvalPrediction = {
  expectedCategory: (typeof EVAL_CATEGORIES)[number];
  predictedCategory: (typeof EVAL_CATEGORIES)[number];
  schemaPassed: boolean;
  latencyMs: number;
  costUsd: number;
};

export type EvalMetrics = {
  totalCases: number;
  precision: number;
  recall: number;
  schemaPassRate: number;
  p95LatencyMs: number;
  costPer100: number;
};

function roundMetric(value: number): number {
  return Number(value.toFixed(4));
}

export function percentile(values: number[], percentileRank: number): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentileRank / 100) * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
}

export function computeEvalMetrics(predictions: EvalPrediction[]): EvalMetrics {
  const totalCases = predictions.length;
  if (totalCases === 0) {
    return {
      totalCases: 0,
      precision: 0,
      recall: 0,
      schemaPassRate: 0,
      p95LatencyMs: 0,
      costPer100: 0,
    };
  }

  const labels = EVAL_CATEGORIES.filter((label) =>
    predictions.some((prediction) => prediction.expectedCategory === label),
  );

  let precisionSum = 0;
  let recallSum = 0;

  for (const label of labels) {
    const truePositive = predictions.filter(
      (prediction) =>
        prediction.expectedCategory === label &&
        prediction.predictedCategory === label,
    ).length;
    const falsePositive = predictions.filter(
      (prediction) =>
        prediction.expectedCategory !== label &&
        prediction.predictedCategory === label,
    ).length;
    const falseNegative = predictions.filter(
      (prediction) =>
        prediction.expectedCategory === label &&
        prediction.predictedCategory !== label,
    ).length;

    precisionSum +=
      truePositive + falsePositive === 0
        ? 0
        : truePositive / (truePositive + falsePositive);
    recallSum +=
      truePositive + falseNegative === 0
        ? 0
        : truePositive / (truePositive + falseNegative);
  }

  const schemaPasses = predictions.filter(
    (prediction) => prediction.schemaPassed,
  ).length;
  const totalCost = predictions.reduce(
    (sum, prediction) => sum + prediction.costUsd,
    0,
  );

  return {
    totalCases,
    precision: roundMetric(precisionSum / labels.length),
    recall: roundMetric(recallSum / labels.length),
    schemaPassRate: roundMetric(schemaPasses / totalCases),
    p95LatencyMs: Math.round(
      percentile(
        predictions.map((prediction) => prediction.latencyMs),
        95,
      ),
    ),
    costPer100: Number(((totalCost / totalCases) * 100).toFixed(6)),
  };
}

export function formatEvalMarkdownTable(options: {
  promptVersion: string;
  metrics: EvalMetrics;
}): string {
  const { promptVersion, metrics } = options;
  return [
    "| Prompt Version | Precision | Recall | Schema Pass Rate | p95 Latency | Cost / 100 Mentions |",
    "| --- | --- | --- | --- | --- | --- |",
    `| ${promptVersion} | ${metrics.precision.toFixed(4)} | ${metrics.recall.toFixed(4)} | ${metrics.schemaPassRate.toFixed(4)} | ${metrics.p95LatencyMs} ms | $${metrics.costPer100.toFixed(6)} |`,
  ].join("\n");
}
