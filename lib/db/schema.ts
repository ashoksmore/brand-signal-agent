import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const triageCategoryEnum = pgEnum("triage_category", [
  "brand_abuse",
  "bug_report",
  "buying_intent",
  "noise",
]);

export const triageSeverityEnum = pgEnum("triage_severity", [
  "low",
  "medium",
  "high",
]);

export const triageStatusEnum = pgEnum("triage_status", [
  "pending",
  "approved",
  "dismissed",
]);

export const watchlists = pgTable("watchlists", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandName: text("brand_name").notNull(),
  officialDomains: text("official_domains")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  keywords: text("keywords")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rawMentions = pgTable("raw_mentions", {
  id: uuid("id").defaultRandom().primaryKey(),
  watchlistId: uuid("watchlist_id")
    .notNull()
    .references(() => watchlists.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  externalId: text("external_id").notNull(),
  url: text("url").notNull(),
  contentHash: text("content_hash").notNull().unique(),
  title: text("title"),
  body: text("body"),
  author: text("author"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const triageItems = pgTable("triage_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  mentionId: uuid("mention_id")
    .notNull()
    .references(() => rawMentions.id, { onDelete: "cascade" }),
  category: triageCategoryEnum("category").notNull(),
  severity: triageSeverityEnum("severity").notNull(),
  confidence: real("confidence").notNull(),
  evidenceQuote: text("evidence_quote"),
  reasoning: text("reasoning"),
  draftAction: text("draft_action"),
  status: triageStatusEnum("status").notNull().default("pending"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
});

export const agentTraces = pgTable("agent_traces", {
  id: uuid("id").defaultRandom().primaryKey(),
  triageItemId: uuid("triage_item_id")
    .notNull()
    .references(() => triageItems.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  toolCallsJson: jsonb("tool_calls_json").notNull(),
  inputTokens: integer("input_tokens").notNull(),
  outputTokens: integer("output_tokens").notNull(),
  latencyMs: integer("latency_ms").notNull(),
  costUsd: real("cost_usd").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const evalRuns = pgTable("eval_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  promptVersion: text("prompt_version").notNull(),
  model: text("model").notNull(),
  totalCases: integer("total_cases").notNull(),
  precision: real("precision").notNull(),
  recall: real("recall").notNull(),
  schemaPassRate: real("schema_pass_rate").notNull(),
  p95LatencyMs: integer("p95_latency_ms").notNull(),
  costPer100: real("cost_per_100").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Watchlist = typeof watchlists.$inferSelect;
export type NewWatchlist = typeof watchlists.$inferInsert;
