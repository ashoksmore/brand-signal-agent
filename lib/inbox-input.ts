import { z } from "zod";

export const triageCategorySchema = z.enum([
  "brand_abuse",
  "bug_report",
  "buying_intent",
  "noise",
]);

export const triageSeveritySchema = z.enum(["low", "medium", "high"]);
export const triageStatusSchema = z.enum(["pending", "approved", "dismissed"]);

export const inboxQuerySchema = z.object({
  category: triageCategorySchema.optional(),
  severity: triageSeveritySchema.optional(),
  status: triageStatusSchema.optional(),
});

export const reviewTriageSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("dismiss") }),
  z.object({
    action: z.literal("edit"),
    draftAction: z.string().trim().min(1, "Draft action is required"),
    category: triageCategorySchema.optional(),
    severity: triageSeveritySchema.optional(),
  }),
]);

export const inboxScanSchema = z.object({
  watchlistId: z
    .string({ error: "watchlistId is required" })
    .uuid("watchlistId must be a UUID"),
});

export const triageItemIdSchema = z
  .string({ error: "id is required" })
  .uuid("id must be a UUID");

export function parseInboxQuery(searchParams: URLSearchParams):
  | {
      success: true;
      data: z.infer<typeof inboxQuerySchema>;
    }
  | { success: false; error: string } {
  const parsed = inboxQuerySchema.safeParse({
    category: searchParams.get("category") || undefined,
    severity: searchParams.get("severity") || undefined,
    status: searchParams.get("status") || undefined,
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid inbox filters",
    };
  }

  return { success: true, data: parsed.data };
}

export function parseReviewTriageInput(input: unknown):
  | { success: true; data: z.infer<typeof reviewTriageSchema> }
  | { success: false; error: string } {
  const parsed = reviewTriageSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid review payload",
    };
  }

  return { success: true, data: parsed.data };
}

export function parseInboxScanInput(input: unknown):
  | { success: true; data: z.infer<typeof inboxScanSchema> }
  | { success: false; error: string } {
  const parsed = inboxScanSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid scan payload",
    };
  }

  return { success: true, data: parsed.data };
}

export function parseTriageItemId(id: string):
  | { success: true; data: string }
  | { success: false; error: string } {
  const parsed = triageItemIdSchema.safeParse(id);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid triage item id",
    };
  }

  return { success: true, data: parsed.data };
}

export function parseWatchlistIdQuery(watchlistId: string | null):
  | { success: true; data: string }
  | { success: false; error: string } {
  const parsed = inboxScanSchema.safeParse({ watchlistId: watchlistId ?? "" });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "watchlistId is required",
    };
  }

  return { success: true, data: parsed.data.watchlistId };
}
