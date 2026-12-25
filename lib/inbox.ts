import { and, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import { triageMention } from "@/lib/agent/triage";
import { getDb } from "@/lib/db";
import {
  agentTraces,
  rawMentions,
  triageItems,
  watchlists,
} from "@/lib/db/schema";
import type { parseInboxQuery, parseReviewTriageInput } from "@/lib/inbox-input";
import { scanWatchlist, type ScanResult } from "@/lib/scan";

export type InboxFilters = Extract<
  ReturnType<typeof parseInboxQuery>,
  { success: true }
>["data"];

export type ReviewTriageInput = Extract<
  ReturnType<typeof parseReviewTriageInput>,
  { success: true }
>["data"];

export type InboxTrace = {
  id: string;
  model: string;
  toolCallsJson: unknown;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
  createdAt: Date;
};

export type InboxItem = {
  id: string;
  category: "brand_abuse" | "bug_report" | "buying_intent" | "noise";
  severity: "low" | "medium" | "high";
  confidence: number;
  evidenceQuote: string | null;
  reasoning: string | null;
  draftAction: string | null;
  status: "pending" | "approved" | "dismissed";
  reviewedAt: Date | null;
  mention: {
    id: string;
    watchlistId: string;
    source: string;
    url: string;
    title: string | null;
    body: string | null;
    author: string | null;
    brandName: string;
  };
  traces: InboxTrace[];
};

export type InboxScanResult = {
  scan: ScanResult;
  triaged: number;
  mentionIds: string[];
};

export class TriageItemNotFoundError extends Error {
  constructor(id: string) {
    super(`Triage item ${id} was not found`);
    this.name = "TriageItemNotFoundError";
  }
}

function inboxSelect() {
  return {
    id: triageItems.id,
    category: triageItems.category,
    severity: triageItems.severity,
    confidence: triageItems.confidence,
    evidenceQuote: triageItems.evidenceQuote,
    reasoning: triageItems.reasoning,
    draftAction: triageItems.draftAction,
    status: triageItems.status,
    reviewedAt: triageItems.reviewedAt,
    mentionId: rawMentions.id,
    watchlistId: rawMentions.watchlistId,
    source: rawMentions.source,
    url: rawMentions.url,
    title: rawMentions.title,
    body: rawMentions.body,
    author: rawMentions.author,
    brandName: watchlists.brandName,
  };
}

async function attachTraces(
  rows: Array<{
    id: string;
    category: InboxItem["category"];
    severity: InboxItem["severity"];
    confidence: number;
    evidenceQuote: string | null;
    reasoning: string | null;
    draftAction: string | null;
    status: InboxItem["status"];
    reviewedAt: Date | null;
    mentionId: string;
    watchlistId: string;
    source: string;
    url: string;
    title: string | null;
    body: string | null;
    author: string | null;
    brandName: string;
  }>,
): Promise<InboxItem[]> {
  const db = getDb();
  const itemIds = rows.map((row) => row.id);
  const traces =
    itemIds.length === 0
      ? []
      : await db
          .select()
          .from(agentTraces)
          .where(inArray(agentTraces.triageItemId, itemIds))
          .orderBy(desc(agentTraces.createdAt));

  const tracesByItem = new Map<string, InboxTrace[]>();
  for (const trace of traces) {
    const current = tracesByItem.get(trace.triageItemId) ?? [];
    current.push({
      id: trace.id,
      model: trace.model,
      toolCallsJson: trace.toolCallsJson,
      inputTokens: trace.inputTokens,
      outputTokens: trace.outputTokens,
      latencyMs: trace.latencyMs,
      costUsd: trace.costUsd,
      createdAt: trace.createdAt,
    });
    tracesByItem.set(trace.triageItemId, current);
  }

  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    severity: row.severity,
    confidence: row.confidence,
    evidenceQuote: row.evidenceQuote,
    reasoning: row.reasoning,
    draftAction: row.draftAction,
    status: row.status,
    reviewedAt: row.reviewedAt,
    mention: {
      id: row.mentionId,
      watchlistId: row.watchlistId,
      source: row.source,
      url: row.url,
      title: row.title,
      body: row.body,
      author: row.author,
      brandName: row.brandName,
    },
    traces: tracesByItem.get(row.id) ?? [],
  }));
}

export async function listInboxItems(
  filters: InboxFilters = {},
): Promise<InboxItem[]> {
  const db = getDb();
  const conditions: SQL[] = [];

  if (filters.category) {
    conditions.push(eq(triageItems.category, filters.category));
  }
  if (filters.severity) {
    conditions.push(eq(triageItems.severity, filters.severity));
  }
  if (filters.status) {
    conditions.push(eq(triageItems.status, filters.status));
  }

  const rows = await db
    .select(inboxSelect())
    .from(triageItems)
    .innerJoin(rawMentions, eq(triageItems.mentionId, rawMentions.id))
    .innerJoin(watchlists, eq(rawMentions.watchlistId, watchlists.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(rawMentions.fetchedAt));

  return attachTraces(rows);
}

export async function getInboxItem(id: string): Promise<InboxItem | null> {
  const db = getDb();
  const rows = await db
    .select(inboxSelect())
    .from(triageItems)
    .innerJoin(rawMentions, eq(triageItems.mentionId, rawMentions.id))
    .innerJoin(watchlists, eq(rawMentions.watchlistId, watchlists.id))
    .where(eq(triageItems.id, id))
    .limit(1);

  const [item] = await attachTraces(rows);
  return item ?? null;
}

export async function reviewTriageItem(
  id: string,
  input: ReviewTriageInput,
): Promise<InboxItem> {
  const db = getDb();
  const existing = await getInboxItem(id);

  if (!existing) {
    throw new TriageItemNotFoundError(id);
  }

  if (input.action === "edit") {
    await db
      .update(triageItems)
      .set({
        draftAction: input.draftAction,
        ...(input.category ? { category: input.category } : {}),
        ...(input.severity ? { severity: input.severity } : {}),
        status: "pending",
      })
      .where(eq(triageItems.id, id));
  } else {
    await db
      .update(triageItems)
      .set({
        status: input.action === "approve" ? "approved" : "dismissed",
        reviewedAt: new Date(),
      })
      .where(eq(triageItems.id, id));
  }

  const updated = await getInboxItem(id);
  if (!updated) {
    throw new TriageItemNotFoundError(id);
  }

  return updated;
}

export async function listUntriagedMentionIds(
  watchlistId: string,
): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ id: rawMentions.id })
    .from(rawMentions)
    .leftJoin(triageItems, eq(triageItems.mentionId, rawMentions.id))
    .where(
      and(eq(rawMentions.watchlistId, watchlistId), isNull(triageItems.id)),
    );

  return rows.map((row) => row.id);
}

export async function runInboxScan(
  watchlistId: string,
): Promise<InboxScanResult> {
  const scan = await scanWatchlist(watchlistId);
  const mentionIds = await listUntriagedMentionIds(watchlistId);

  for (const mentionId of mentionIds) {
    await triageMention(mentionId);
  }

  return {
    scan,
    triaged: mentionIds.length,
    mentionIds,
  };
}
