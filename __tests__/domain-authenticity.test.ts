import { describe, expect, it } from "vitest";
import {
  isLookalikeHost,
  isOfficialHost,
} from "@/lib/agent/tools";

describe("domain authenticity heuristics", () => {
  it("accepts official domains and subdomains", () => {
    expect(isOfficialHost("acme.com", ["acme.com"])).toBe(true);
    expect(isOfficialHost("login.acme.com", ["acme.com"])).toBe(true);
    expect(isOfficialHost("acme-login.com", ["acme.com"])).toBe(false);
  });

  it("flags lookalike hosts", () => {
    expect(isLookalikeHost("acme-login.com", ["acme.com"], "Acme")).toBe(true);
    expect(isLookalikeHost("acme.com", ["acme.com"], "Acme")).toBe(false);
  });
});
