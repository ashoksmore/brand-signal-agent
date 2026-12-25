import {
  createAnthropicAgentClient,
  type AgentClient,
} from "@/lib/agent/client";
import { HAIKU_MODEL, SONNET_MODEL, shouldEscalate } from "@/lib/agent/models";
import { runBoundedAgent } from "@/lib/agent/triage";
import type { Watchlist } from "@/lib/db/schema";
import {
  loadEvalDataset,
  type EvalCase,
  type EvalDataset,
} from "@/lib/eval/dataset";
import {
  computeEvalMetrics,
  type EvalMetrics,
  type EvalPrediction,
} from "@/lib/eval/metrics";
import { createEvalToolRuntime } from "@/lib/eval/tools";

export const EVAL_MODEL_LABEL = `tiered:${HAIKU_MODEL}+${SONNET_MODEL}`;

export type EvalCaseResult = EvalPrediction & {
  id: string;
  escalated: boolean;
};

export type EvalRunResult = {
  promptVersion: string;
  model: string;
  metrics: EvalMetrics;
  cases: EvalCaseResult[];
};

function toWatchlist(dataset: EvalDataset): Watchlist {
  return {
    id: dataset.watchlist.id,
    brandName: dataset.watchlist.brandName,
    officialDomains: dataset.watchlist.officialDomains,
    keywords: dataset.watchlist.keywords,
    createdAt: new Date("2026-12-25T00:00:00.000Z"),
  };
}

export async function evaluateCase(options: {
  client: AgentClient;
  watchlist: Watchlist;
  evalCase: EvalCase;
}): Promise<EvalCaseResult> {
  const mention = {
    id: options.evalCase.id,
    watchlistId: options.watchlist.id,
    source: options.evalCase.source,
    url: options.evalCase.url,
    title: options.evalCase.title,
    body: options.evalCase.body,
    author: options.evalCase.author,
  };
  const tools = createEvalToolRuntime(options.watchlist, options.evalCase);

  const haikuRun = await runBoundedAgent({
    client: options.client,
    model: HAIKU_MODEL,
    mention,
    watchlist: options.watchlist,
    tools,
  });

  let output = haikuRun.output;
  const schemaPassed = !haikuRun.needsManualReview;
  let latencyMs = haikuRun.latencyMs;
  let costUsd = haikuRun.costUsd;
  let escalated = false;

  if (!haikuRun.needsManualReview && shouldEscalate(haikuRun.output)) {
    escalated = true;
    const sonnetRun = await runBoundedAgent({
      client: options.client,
      model: SONNET_MODEL,
      mention,
      watchlist: options.watchlist,
      tools,
      priorOutput: haikuRun.output,
    });
    latencyMs += sonnetRun.latencyMs;
    costUsd += sonnetRun.costUsd;
    if (!sonnetRun.needsManualReview) {
      output = sonnetRun.output;
    }
  }

  return {
    id: options.evalCase.id,
    expectedCategory: options.evalCase.expectedCategory,
    predictedCategory: output.category,
    schemaPassed,
    latencyMs,
    costUsd,
    escalated,
  };
}

export async function runEval(
  options: {
    client?: AgentClient;
    dataset?: EvalDataset;
  } = {},
): Promise<EvalRunResult> {
  const dataset = options.dataset ?? loadEvalDataset();
  const client = options.client ?? createAnthropicAgentClient();
  const watchlist = toWatchlist(dataset);
  const cases: EvalCaseResult[] = [];

  for (const evalCase of dataset.cases) {
    cases.push(
      await evaluateCase({
        client,
        watchlist,
        evalCase,
      }),
    );
  }

  return {
    promptVersion: dataset.promptVersion,
    model: EVAL_MODEL_LABEL,
    metrics: computeEvalMetrics(cases),
    cases,
  };
}
