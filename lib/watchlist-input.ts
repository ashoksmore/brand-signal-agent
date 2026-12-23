import { z } from "zod";

const stringListSchema = z.union([
  z.array(z.string()),
  z.string(),
]);

export const createWatchlistSchema = z.object({
  brandName: z
    .string({ error: "Brand name is required" })
    .trim()
    .min(1, "Brand name is required"),
  officialDomains: stringListSchema.optional().default([]),
  keywords: stringListSchema.optional().default([]),
});

export type CreateWatchlistInput = z.infer<typeof createWatchlistSchema>;

export function parseStringList(value: string[] | string | undefined): string[] {
  const items = Array.isArray(value)
    ? value
    : (value ?? "")
        .split(",")
        .map((item) => item.trim());

  return [...new Set(items.map((item) => item.trim()).filter(Boolean))];
}

export function parseCreateWatchlistInput(input: unknown):
  | {
      success: true;
      data: {
        brandName: string;
        officialDomains: string[];
        keywords: string[];
      };
    }
  | { success: false; error: string } {
  const parsed = createWatchlistSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid watchlist payload",
    };
  }

  return {
    success: true,
    data: {
      brandName: parsed.data.brandName,
      officialDomains: parseStringList(parsed.data.officialDomains),
      keywords: parseStringList(parsed.data.keywords),
    },
  };
}
