import { config } from "dotenv";
import { AnthropicConfigError } from "@/lib/agent/client";
import { DatabaseConfigError } from "@/lib/db";
import { formatEvalMarkdownTable } from "@/lib/eval/metrics";
import { runEval } from "@/lib/eval/run";
import { saveEvalRun } from "@/lib/eval/store";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AnthropicConfigError();
  }

  if (!process.env.DATABASE_URL) {
    throw new DatabaseConfigError();
  }

  const result = await runEval();
  const table = formatEvalMarkdownTable({
    promptVersion: result.promptVersion,
    metrics: result.metrics,
  });

  console.log(table);

  await saveEvalRun({
    promptVersion: result.promptVersion,
    model: result.model,
    metrics: result.metrics,
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Eval failed";
  console.error(message);
  process.exitCode = 1;
});
