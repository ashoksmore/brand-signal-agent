import { z } from "zod";
import evalCases from "@/data/eval-cases.json";

export const EVAL_CATEGORIES = [
  "brand_abuse",
  "bug_report",
  "buying_intent",
  "noise",
] as const;

export const evalCaseSchema = z.object({
  id: z.string().min(1),
  expectedCategory: z.enum(EVAL_CATEGORIES),
  source: z.string().min(1),
  url: z.string().min(1),
  title: z.string().nullable(),
  body: z.string().nullable(),
  author: z.string().nullable(),
  notes: z.string().optional(),
});

export const evalDatasetSchema = z.object({
  promptVersion: z.string().min(1),
  watchlist: z.object({
    id: z.string().uuid(),
    brandName: z.string().min(1),
    officialDomains: z.array(z.string()),
    keywords: z.array(z.string()),
  }),
  cases: z.array(evalCaseSchema).min(1),
});

export type EvalCase = z.infer<typeof evalCaseSchema>;
export type EvalDataset = z.infer<typeof evalDatasetSchema>;

export function loadEvalDataset(input: unknown = evalCases): EvalDataset {
  const dataset = evalDatasetSchema.parse(input);

  if (dataset.cases.length !== 60) {
    throw new Error("Eval dataset must contain 60 labeled cases");
  }

  return dataset;
}
