import { describe, expect, it, vi } from "vitest";
import type { AgentClient, AgentCompletion } from "@/lib/agent/client";
import { calculateCostUsd } from "@/lib/agent/cost";
import { HAIKU_MODEL, SONNET_MODEL } from "@/lib/agent/models";
import type { TriageStore } from "@/lib/agent/store";
import { runBoundedAgent, triageMention } from "@/lib/agent/triage";
import type { ToolRuntime } from "@/lib/agent/tools";
import type { Watchlist } from "@/lib/db/schema";

const watchlist: Watchlist = {
  id: "11111111-1111-4111-8111-111111111111",
  brandName: "Acme",
  officialDomains: ["acme.com"],
  keywords: ["acme login"],
  createdAt: new Date("2026-12-23T00:00:00.000Z"),
};

const mention = {
  id: "22222222-2222-4222-8222-222222222222",
  watchlistId: watchlist.id,
  source: "reddit",
  url: "https://www.reddit.com/r/acme/comments/abc/login",
  title: "Acme login is down",
  body: "Cannot sign in",
  author: "alice",
};

const validOutput = {
  category: "bug_report" as const,
  severity: "medium" as const,
  confidence: 0.91,
  evidence_quote: "Cannot sign in",
  reasoning: "The post describes a login failure.",
  draft_action: "Queue for support review",
};

function jsonCompletion(
  payload: unknown,
  usage = { inputTokens: 100, outputTokens: 40 },
): AgentCompletion {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    stopReason: "end_turn",
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
  };
}

function textCompletion(text: string): AgentCompletion {
  return {
    content: [{ type: "text", text }],
    stopReason: "end_turn",
    inputTokens: 80,
    outputTokens: 20,
  };
}

function toolCompletion(
  tools: Array<{ id: string; name: string; input: unknown }>,
): AgentCompletion {
  return {
    content: tools.map((tool) => ({
      type: "tool_use" as const,
      id: tool.id,
      name: tool.name,
      input: tool.input,
    })),
    stopReason: "tool_use",
    inputTokens: 50,
    outputTokens: 10,
  };
}

function createTools(): ToolRuntime & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async fetchPageContext(url) {
      calls.push("fetch_page_context");
      return { url, text: "page" };
    },
    async checkDomainAuthenticity(url, watchlistId) {
      calls.push("check_domain_authenticity");
      return { url, watchlistId, authentic: false };
    },
    async searchPriorIncidents(watchlistId, query) {
      calls.push("search_prior_incidents");
      return { watchlistId, query, matches: [] };
    },
  };
}

function createStore(): TriageStore & {
  traces: Array<{ model: string; costUsd: number; inputTokens: number; outputTokens: number }>;
} {
  const traces: Array<{
    model: string;
    costUsd: number;
    inputTokens: number;
    outputTokens: number;
  }> = [];

  return {
    traces,
    async getMention(id) {
      return id === mention.id ? mention : null;
    },
    async getWatchlist(id) {
      return id === watchlist.id ? watchlist : null;
    },
    async insertTriageItem() {
      return "33333333-3333-4333-8333-333333333333";
    },
    async updateTriageItem() {},
    async insertTrace(trace) {
      traces.push({
        model: trace.model,
        costUsd: trace.costUsd,
        inputTokens: trace.inputTokens,
        outputTokens: trace.outputTokens,
      });
    },
  };
}

describe("runBoundedAgent", () => {
  it("retries once after malformed JSON and then accepts a valid object", async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce(textCompletion("not json"))
      .mockResolvedValueOnce(jsonCompletion(validOutput));
    const client: AgentClient = { complete };

    const result = await runBoundedAgent({
      client,
      model: HAIKU_MODEL,
      mention,
      watchlist,
      tools: createTools(),
    });

    expect(complete).toHaveBeenCalledTimes(2);
    expect(result.retries).toBe(1);
    expect(result.needsManualReview).toBe(false);
    expect(result.output).toEqual(validOutput);
  });

  it("flags the item for manual review after one failed retry", async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce(textCompletion("still not json"))
      .mockResolvedValueOnce(textCompletion("{bad"));
    const client: AgentClient = { complete };

    const result = await runBoundedAgent({
      client,
      model: HAIKU_MODEL,
      mention,
      watchlist,
      tools: createTools(),
    });

    expect(complete).toHaveBeenCalledTimes(2);
    expect(result.retries).toBe(1);
    expect(result.needsManualReview).toBe(true);
    expect(result.output.draft_action).toBe("Manual review required");
  });

  it("executes at most 3 tool calls per item", async () => {
    const tools = createTools();
    const complete = vi
      .fn()
      .mockResolvedValueOnce(
        toolCompletion([
          {
            id: "tool-1",
            name: "fetch_page_context",
            input: { url: mention.url },
          },
          {
            id: "tool-2",
            name: "check_domain_authenticity",
            input: { url: mention.url, watchlist_id: watchlist.id },
          },
          {
            id: "tool-3",
            name: "search_prior_incidents",
            input: { watchlist_id: watchlist.id, query: "login" },
          },
          {
            id: "tool-4",
            name: "fetch_page_context",
            input: { url: mention.url },
          },
        ]),
      )
      .mockResolvedValueOnce(jsonCompletion(validOutput));
    const client: AgentClient = { complete };

    const result = await runBoundedAgent({
      client,
      model: HAIKU_MODEL,
      mention,
      watchlist,
      tools,
    });

    expect(tools.calls).toHaveLength(3);
    expect(result.toolCalls.filter((call) => call.executed)).toHaveLength(3);
    expect(result.toolCalls[3]?.executed).toBe(false);
    expect(result.output).toEqual(validOutput);
  });
});

describe("triageMention routing and traces", () => {
  it("escalates from Haiku to Sonnet when confidence is below 0.75", async () => {
    const complete = vi.fn(async ({ model }: { model: string }) => {
      if (model === HAIKU_MODEL) {
        return jsonCompletion({ ...validOutput, confidence: 0.4, severity: "medium" });
      }
      return jsonCompletion({ ...validOutput, confidence: 0.88, severity: "medium" });
    });
    const store = createStore();

    const result = await triageMention(mention.id, {
      client: { complete },
      tools: createTools(),
      store,
    });

    expect(complete.mock.calls.map((call) => call[0].model)).toEqual([
      HAIKU_MODEL,
      SONNET_MODEL,
    ]);
    expect(result.escalated).toBe(true);
    expect(result.status).toBe("pending");
    expect(result.output.confidence).toBe(0.88);
    expect(store.traces.map((trace) => trace.model)).toEqual([
      HAIKU_MODEL,
      SONNET_MODEL,
    ]);
  });

  it("escalates when severity is high even if confidence is strong", async () => {
    const complete = vi.fn(async ({ model }: { model: string }) => {
      if (model === HAIKU_MODEL) {
        return jsonCompletion({ ...validOutput, confidence: 0.95, severity: "high" });
      }
      return jsonCompletion({ ...validOutput, confidence: 0.96, severity: "high" });
    });

    const result = await triageMention(mention.id, {
      client: { complete },
      tools: createTools(),
      store: createStore(),
    });

    expect(result.escalated).toBe(true);
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("does not escalate a confident non-high Haiku result", async () => {
    const complete = vi.fn().mockResolvedValue(jsonCompletion(validOutput));
    const store = createStore();

    const result = await triageMention(mention.id, {
      client: { complete },
      tools: createTools(),
      store,
    });

    expect(result.escalated).toBe(false);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(store.traces).toHaveLength(1);
    expect(store.traces[0]?.costUsd).toBe(
      calculateCostUsd(HAIKU_MODEL, 100, 40),
    );
  });
});
