import { describe, expect, it } from "vitest";
import {
  parseInboxQuery,
  parseInboxScanInput,
  parseReviewTriageInput,
  parseTriageItemId,
} from "@/lib/inbox-input";

describe("parseInboxQuery", () => {
  it("accepts category and severity filters", () => {
    const result = parseInboxQuery(
      new URLSearchParams("category=brand_abuse&severity=high&status=pending"),
    );

    expect(result).toEqual({
      success: true,
      data: {
        category: "brand_abuse",
        severity: "high",
        status: "pending",
      },
    });
  });

  it("rejects an unknown category", () => {
    const result = parseInboxQuery(new URLSearchParams("category=spam"));
    expect(result.success).toBe(false);
  });
});

describe("parseReviewTriageInput", () => {
  it("accepts approve and dismiss actions", () => {
    expect(parseReviewTriageInput({ action: "approve" })).toEqual({
      success: true,
      data: { action: "approve" },
    });
    expect(parseReviewTriageInput({ action: "dismiss" })).toEqual({
      success: true,
      data: { action: "dismiss" },
    });
  });

  it("requires a draft action when editing", () => {
    const result = parseReviewTriageInput({ action: "edit", draftAction: "  " });
    expect(result.success).toBe(false);
  });
});

describe("parseInboxScanInput", () => {
  it("rejects a non-uuid watchlist id", () => {
    const result = parseInboxScanInput({ watchlistId: "watchlist-1" });
    expect(result.success).toBe(false);
  });
});

describe("parseTriageItemId", () => {
  it("rejects a non-uuid id", () => {
    expect(parseTriageItemId("item-1").success).toBe(false);
  });
});
