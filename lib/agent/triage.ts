import { calculateCostUsd } from "@/lib/agent/cost";
import {
  createAnthropicAgentClient,
  type AgentClient,
  type AgentContentBlock,
  type AgentMessage,
} from "@/lib/agent/client";
import {
  HAIKU_MODEL,
  MAX_JSON_RETRIES,
  MAX_TOOL_CALLS,
  SONNET_MODEL,
  shouldEscalate,
} from "@/lib/agent/models";
import {
  MANUAL_REVIEW_OUTPUT,
  parseTriageOutput,
  type TriageOutput,
} from "@/lib/agent/output";
import { createDbTriageStore, type MentionRecord, type TriageStore } from "@/lib/agent/store";
import {
  AGENT_TOOLS,
  createDefaultToolRuntime,
  executeTool,
  type ToolRuntime,
} from "@/lib/agent/tools";
import type { Watchlist } from "@/lib/db/schema";

const SYSTEM_PROMPT = `You are a bounded brand-triage agent.
Classify the mention as brand_abuse, bug_report, buying_intent, or noise.
You may call at most 3 tools: fetch_page_context, check_domain_authenticity, search_prior_incidents.
Never draft an action that posts or contacts anyone automatically.
When finished, return ONLY a JSON object with keys:
category, severity, confidence, evidence_quote, reasoning, draft_action.
severity must be low, medium, or high. confidence must be a number from 0 to 1.`;

export class MentionNotFoundError extends Error {
  constructor(mentionId: string) {
    super(`Mention ${mentionId} was not found`);
    this.name = "MentionNotFoundError";
  }
}

export type ToolCallRecord = {
  name: string;
  input: unknown;
  output: unknown;
  executed: boolean;
};

export type AgentRunResult = {
  model: string;
  output: TriageOutput;
  toolCalls: ToolCallRecord[];
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
  retries: number;
  needsManualReview: boolean;
};

export type TriageResult = {
  triageItemId: string;
  mentionId: string;
  status: "pending";
  output: TriageOutput;
  escalated: boolean;
  runs: AgentRunResult[];
};

function textFromContent(content: AgentContentBlock[]): string {
  return content
    .filter((block): block is { type: "text"; text: string } => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
}

function toolUses(content: AgentContentBlock[]) {
  return content.filter(
    (block): block is { type: "tool_use"; id: string; name: string; input: unknown } =>
      block.type === "tool_use",
  );
}

function mentionPrompt(mention: MentionRecord, watchlist: Watchlist): string {
  return [
    `Watchlist ID: ${watchlist.id}`,
    `Brand: ${watchlist.brandName}`,
    `Official domains: ${watchlist.officialDomains.join(", ") || "none"}`,
    `Keywords: ${watchlist.keywords.join(", ") || "none"}`,
    `Source: ${mention.source}`,
    `URL: ${mention.url}`,
    `Title: ${mention.title ?? ""}`,
    `Author: ${mention.author ?? ""}`,
    `Body: ${mention.body ?? ""}`,
  ].join("\n");
}

export async function runBoundedAgent(options: {
  client: AgentClient;
  model: string;
  mention: MentionRecord;
  watchlist: Watchlist;
  tools: ToolRuntime;
  priorOutput?: TriageOutput;
}): Promise<AgentRunResult> {
  const started = Date.now();
  const toolCalls: ToolCallRecord[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let retries = 0;
  let executedTools = 0;

  const messages: AgentMessage[] = [
    {
      role: "user",
      content: options.priorOutput
        ? `${mentionPrompt(options.mention, options.watchlist)}\n\nHaiku draft:\n${JSON.stringify(options.priorOutput)}`
        : mentionPrompt(options.mention, options.watchlist),
    },
  ];

  let finalText = "";

  for (let turn = 0; turn < 6; turn += 1) {
    const completion = await options.client.complete({
      model: options.model,
      system: SYSTEM_PROMPT,
      messages,
      tools: AGENT_TOOLS,
    });

    inputTokens += completion.inputTokens;
    outputTokens += completion.outputTokens;
    messages.push({ role: "assistant", content: completion.content });

    const requestedTools = toolUses(completion.content);
    if (requestedTools.length === 0) {
      finalText = textFromContent(completion.content);
      break;
    }

    const toolResults: Array<Record<string, unknown>> = [];

    for (const tool of requestedTools) {
      if (executedTools >= MAX_TOOL_CALLS) {
        const output = { error: `Tool call cap of ${MAX_TOOL_CALLS} reached` };
        toolCalls.push({
          name: tool.name,
          input: tool.input,
          output,
          executed: false,
        });
        toolResults.push({
          type: "tool_result",
          tool_use_id: tool.id,
          content: JSON.stringify(output),
          is_error: true,
        });
        continue;
      }

      executedTools += 1;
      try {
        const output = await executeTool(tool.name, tool.input, options.tools);
        toolCalls.push({
          name: tool.name,
          input: tool.input,
          output,
          executed: true,
        });
        toolResults.push({
          type: "tool_result",
          tool_use_id: tool.id,
          content: JSON.stringify(output),
        });
      } catch (error) {
        const output = {
          error: error instanceof Error ? error.message : "Tool failed",
        };
        toolCalls.push({
          name: tool.name,
          input: tool.input,
          output,
          executed: true,
        });
        toolResults.push({
          type: "tool_result",
          tool_use_id: tool.id,
          content: JSON.stringify(output),
          is_error: true,
        });
      }
    }

    messages.push({ role: "user", content: toolResults });
  }

  let parsed = parseTriageOutput(finalText);
  while (!parsed.success && retries < MAX_JSON_RETRIES) {
    retries += 1;
    messages.push({
      role: "user",
      content:
        "Your previous response was not valid JSON matching the required schema. Return ONLY the JSON object.",
    });

    const retry = await options.client.complete({
      model: options.model,
      system: SYSTEM_PROMPT,
      messages,
      tools: AGENT_TOOLS,
    });
    inputTokens += retry.inputTokens;
    outputTokens += retry.outputTokens;
    finalText = textFromContent(retry.content);
    parsed = parseTriageOutput(finalText);
  }

  const needsManualReview = !parsed.success;
  const output = parsed.success ? parsed.data : MANUAL_REVIEW_OUTPUT;
  const latencyMs = Date.now() - started;

  return {
    model: options.model,
    output,
    toolCalls,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd: calculateCostUsd(options.model, inputTokens, outputTokens),
    retries,
    needsManualReview,
  };
}

export async function triageMention(
  mentionId: string,
  options: {
    client?: AgentClient;
    tools?: ToolRuntime;
    store?: TriageStore;
  } = {},
): Promise<TriageResult> {
  const store = options.store ?? createDbTriageStore();
  const tools = options.tools ?? createDefaultToolRuntime();
  const client = options.client ?? createAnthropicAgentClient();

  const mention = await store.getMention(mentionId);
  if (!mention) {
    throw new MentionNotFoundError(mentionId);
  }

  const watchlist = await store.getWatchlist(mention.watchlistId);
  if (!watchlist) {
    throw new Error(`Watchlist ${mention.watchlistId} was not found`);
  }

  const haikuRun = await runBoundedAgent({
    client,
    model: HAIKU_MODEL,
    mention,
    watchlist,
    tools,
  });

  const triageItemId = await store.insertTriageItem(mentionId, haikuRun.output);
  await store.insertTrace({
    triageItemId,
    model: haikuRun.model,
    toolCallsJson: haikuRun.toolCalls,
    inputTokens: haikuRun.inputTokens,
    outputTokens: haikuRun.outputTokens,
    latencyMs: haikuRun.latencyMs,
    costUsd: haikuRun.costUsd,
  });

  const runs = [haikuRun];
  let output = haikuRun.output;
  let escalated = false;

  if (!haikuRun.needsManualReview && shouldEscalate(haikuRun.output)) {
    escalated = true;
    const sonnetRun = await runBoundedAgent({
      client,
      model: SONNET_MODEL,
      mention,
      watchlist,
      tools,
      priorOutput: haikuRun.output,
    });
    runs.push(sonnetRun);

    if (!sonnetRun.needsManualReview) {
      output = sonnetRun.output;
      await store.updateTriageItem(triageItemId, output);
    }

    await store.insertTrace({
      triageItemId,
      model: sonnetRun.model,
      toolCallsJson: sonnetRun.toolCalls,
      inputTokens: sonnetRun.inputTokens,
      outputTokens: sonnetRun.outputTokens,
      latencyMs: sonnetRun.latencyMs,
      costUsd: sonnetRun.costUsd,
    });
  }

  return {
    triageItemId,
    mentionId,
    status: "pending",
    output,
    escalated,
    runs,
  };
}
