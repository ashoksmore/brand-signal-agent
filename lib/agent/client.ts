import Anthropic from "@anthropic-ai/sdk";
import { AGENT_TOOLS } from "@/lib/agent/tools";

export type AgentContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: string; [key: string]: unknown };

export type AgentMessage = {
  role: "user" | "assistant";
  content: string | AgentContentBlock[] | Array<Record<string, unknown>>;
};

export type AgentCompletion = {
  content: AgentContentBlock[];
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
};

export type AgentClient = {
  complete(args: {
    model: string;
    system: string;
    messages: AgentMessage[];
    tools?: typeof AGENT_TOOLS;
  }): Promise<AgentCompletion>;
};

export class AnthropicConfigError extends Error {
  constructor(message = "ANTHROPIC_API_KEY is not configured") {
    super(message);
    this.name = "AnthropicConfigError";
  }
}

export function createAnthropicAgentClient(): AgentClient {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new AnthropicConfigError();
  }

  const client = new Anthropic({ apiKey });

  return {
    async complete({ model, system, messages, tools }) {
      const response = await client.messages.create({
        model,
        max_tokens: 1024,
        system,
        messages: messages as Anthropic.MessageParam[],
        tools: tools ?? AGENT_TOOLS,
      });

      return {
        content: response.content as AgentContentBlock[],
        stopReason: response.stop_reason,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      };
    },
  };
}
