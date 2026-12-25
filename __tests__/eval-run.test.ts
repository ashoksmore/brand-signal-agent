import { describe, expect, it } from "vitest";
import type { AgentClient, AgentCompletion } from "@/lib/agent/client";
import { HAIKU_MODEL } from "@/lib/agent/models";
import { loadEvalDataset } from "@/lib/eval/dataset";
import { runEval } from "@/lib/eval/run";

function jsonCompletion(payload: unknown): AgentCompletion {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    stopReason: "end_turn",
    inputTokens: 100,
    outputTokens: 40,
  };
}

describe("runEval", () => {
  it("scores mocked model outputs without calling the live API", async () => {
    const dataset = loadEvalDataset();
    const byBody = new Map(
      dataset.cases.map((evalCase) => [evalCase.body ?? "", evalCase]),
    );

    const client: AgentClient = {
      async complete({ messages, model }) {
        expect(model === HAIKU_MODEL || model.length > 0).toBe(true);
        const first = messages[0];
        const content =
          typeof first?.content === "string" ? first.content : JSON.stringify(first);
        const matched = [...byBody.entries()].find(([body]) =>
          body ? content.includes(body) : false,
        );
        const expected = matched?.[1]?.expectedCategory ?? "noise";

        return jsonCompletion({
          category: expected,
          severity: "low",
          confidence: 0.91,
          evidence_quote: "quoted evidence",
          reasoning: "Mocked classification for eval.",
          draft_action: "Queue for human review",
        });
      },
    };

    const result = await runEval({ client, dataset });

    expect(result.metrics.totalCases).toBe(60);
    expect(result.metrics.precision).toBe(1);
    expect(result.metrics.recall).toBe(1);
    expect(result.metrics.schemaPassRate).toBe(1);
    expect(result.cases.every((item) => item.schemaPassed)).toBe(true);
  });

  it("counts malformed JSON as a schema failure", async () => {
    const dataset = loadEvalDataset();
    const client: AgentClient = {
      async complete() {
        return {
          content: [{ type: "text", text: "not json" }],
          stopReason: "end_turn",
          inputTokens: 20,
          outputTokens: 10,
        };
      },
    };

    const result = await runEval({
      client,
      dataset: { ...dataset, cases: dataset.cases.slice(0, 1) },
    });

    expect(result.metrics.schemaPassRate).toBe(0);
    expect(result.cases[0]?.predictedCategory).toBe("noise");
  });
});
