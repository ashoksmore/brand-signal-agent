import { describe, expect, it } from "vitest";
import {
  parseCreateWatchlistInput,
  parseStringList,
} from "@/lib/watchlist-input";

describe("parseStringList", () => {
  it("splits comma-separated values and drops empties", () => {
    expect(parseStringList(" acme.com, acme.io, , acme.com ")).toEqual([
      "acme.com",
      "acme.io",
    ]);
  });
});

describe("parseCreateWatchlistInput", () => {
  it("accepts a brand name with list fields", () => {
    const result = parseCreateWatchlistInput({
      brandName: " Acme ",
      officialDomains: "acme.com, acme.io",
      keywords: ["acme login", "acme support"],
    });

    expect(result).toEqual({
      success: true,
      data: {
        brandName: "Acme",
        officialDomains: ["acme.com", "acme.io"],
        keywords: ["acme login", "acme support"],
      },
    });
  });

  it("rejects a missing brand name", () => {
    const result = parseCreateWatchlistInput({
      officialDomains: ["acme.com"],
    });

    expect(result.success).toBe(false);
  });
});
