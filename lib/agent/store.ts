import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  agentTraces,
  rawMentions,
  triageItems,
  watchlists,
  type Watchlist,
} from "@/lib/db/schema";
import type { TriageOutput } from "@/lib/agent/output";

export type MentionRecord = {
  id: string;
  watchlistId: string;
  source: string;
  url: string;
  title: string | null;
  body: string | null;
  author: string | null;
};

export type TraceInsert = {
  triageItemId: string;
  model: string;
  toolCallsJson: unknown;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
};

export type TriageStore = {
  getMention(id: string): Promise<MentionRecord | null>;
  getWatchlist(id: string): Promise<Watchlist | null>;
  insertTriageItem(mentionId: string, output: TriageOutput): Promise<string>;
  updateTriageItem(id: string, output: TriageOutput): Promise<void>;
  insertTrace(trace: TraceInsert): Promise<void>;
};

export function createDbTriageStore(): TriageStore {
  return {
    async getMention(id) {
      const db = getDb();
      const [mention] = await db
        .select({
          id: rawMentions.id,
          watchlistId: rawMentions.watchlistId,
          source: rawMentions.source,
          url: rawMentions.url,
          title: rawMentions.title,
          body: rawMentions.body,
          author: rawMentions.author,
        })
        .from(rawMentions)
        .where(eq(rawMentions.id, id))
        .limit(1);
      return mention ?? null;
    },

    async getWatchlist(id) {
      const db = getDb();
      const [watchlist] = await db
        .select()
        .from(watchlists)
        .where(eq(watchlists.id, id))
        .limit(1);
      return watchlist ?? null;
    },

    async insertTriageItem(mentionId, output) {
      const db = getDb();
      const [created] = await db
        .insert(triageItems)
        .values({
          mentionId,
          category: output.category,
          severity: output.severity,
          confidence: output.confidence,
          evidenceQuote: output.evidence_quote,
          reasoning: output.reasoning,
          draftAction: output.draft_action,
          status: "pending",
        })
        .returning({ id: triageItems.id });

      if (!created) {
        throw new Error("Failed to create triage item");
      }

      return created.id;
    },

    async updateTriageItem(id, output) {
      const db = getDb();
      await db
        .update(triageItems)
        .set({
          category: output.category,
          severity: output.severity,
          confidence: output.confidence,
          evidenceQuote: output.evidence_quote,
          reasoning: output.reasoning,
          draftAction: output.draft_action,
          status: "pending",
        })
        .where(eq(triageItems.id, id));
    },

    async insertTrace(trace) {
      const db = getDb();
      await db.insert(agentTraces).values({
        triageItemId: trace.triageItemId,
        model: trace.model,
        toolCallsJson: trace.toolCallsJson,
        inputTokens: trace.inputTokens,
        outputTokens: trace.outputTokens,
        latencyMs: trace.latencyMs,
        costUsd: trace.costUsd,
      });
    },
  };
}
