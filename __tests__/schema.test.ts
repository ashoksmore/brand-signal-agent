import { getTableName } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  agentTraces,
  evalRuns,
  rawMentions,
  triageItems,
  watchlists,
} from "@/lib/db/schema";

describe("database schema", () => {
  it("defines the five required tables", () => {
    expect(getTableName(watchlists)).toBe("watchlists");
    expect(getTableName(rawMentions)).toBe("raw_mentions");
    expect(getTableName(triageItems)).toBe("triage_items");
    expect(getTableName(agentTraces)).toBe("agent_traces");
    expect(getTableName(evalRuns)).toBe("eval_runs");
  });

  it("includes the watchlist and mention columns from the spec", () => {
    expect(watchlists.brandName.name).toBe("brand_name");
    expect(watchlists.officialDomains.name).toBe("official_domains");
    expect(watchlists.keywords.name).toBe("keywords");
    expect(rawMentions.contentHash.name).toBe("content_hash");
    expect(rawMentions.contentHash.isUnique).toBe(true);
  });
});
