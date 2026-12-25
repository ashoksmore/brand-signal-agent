import { beforeEach, describe, expect, it, vi } from "vitest";

const listInboxItems = vi.fn();
const reviewTriageItem = vi.fn();
const runInboxScan = vi.fn();
const listUntriagedMentionIds = vi.fn();

vi.mock("@/lib/inbox", async () => {
  const actual = await vi.importActual<typeof import("@/lib/inbox")>("@/lib/inbox");
  return {
    ...actual,
    listInboxItems,
    reviewTriageItem,
    runInboxScan,
    listUntriagedMentionIds,
  };
});

const sampleItem = {
  id: "33333333-3333-4333-8333-333333333333",
  category: "brand_abuse",
  severity: "high",
  confidence: 0.92,
  evidenceQuote: "Visit acme-login.example for support",
  reasoning: "Lookalike login page.",
  draftAction: "Queue takedown review",
  status: "pending",
  reviewedAt: null,
  mention: {
    id: "22222222-2222-4222-8222-222222222222",
    watchlistId: "11111111-1111-4111-8111-111111111111",
    source: "reddit",
    url: "https://www.reddit.com/r/acme/comments/abc",
    title: "Acme support",
    body: "Visit acme-login.example for support",
    author: "alice",
    brandName: "Acme",
  },
  traces: [
    {
      id: "44444444-4444-4444-8444-444444444444",
      model: "claude-haiku-5-5",
      toolCallsJson: [{ name: "check_domain_authenticity" }],
      inputTokens: 120,
      outputTokens: 40,
      latencyMs: 850,
      costUsd: 0.000032,
      createdAt: "2026-12-25T00:00:00.000Z",
    },
  ],
};

describe("/api/inbox", () => {
  beforeEach(() => {
    listInboxItems.mockReset();
    reviewTriageItem.mockReset();
    runInboxScan.mockReset();
    listUntriagedMentionIds.mockReset();
  });

  it("returns inbox items with filters", async () => {
    listInboxItems.mockResolvedValue([sampleItem]);

    const { GET } = await import("@/app/api/inbox/route");
    const response = await GET(
      new Request(
        "http://localhost:3000/api/inbox?category=brand_abuse&severity=high&status=pending",
      ),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(listInboxItems).toHaveBeenCalledWith({
      category: "brand_abuse",
      severity: "high",
      status: "pending",
    });
    expect(payload.items[0].evidenceQuote).toContain("acme-login.example");
    expect(payload.items[0].traces[0].model).toBe("claude-haiku-5-5");
  });

  it("approves a triage item without sending anything externally", async () => {
    reviewTriageItem.mockResolvedValue({ ...sampleItem, status: "approved" });

    const { PATCH } = await import("@/app/api/inbox/[id]/route");
    const response = await PATCH(
      new Request(
        "http://localhost:3000/api/inbox/33333333-3333-4333-8333-333333333333",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve" }),
        },
      ),
      { params: Promise.resolve({ id: "33333333-3333-4333-8333-333333333333" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(reviewTriageItem).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333333",
      { action: "approve" },
    );
    expect(payload.item.status).toBe("approved");
  });

  it("edits a draft action and keeps the item pending", async () => {
    reviewTriageItem.mockResolvedValue({
      ...sampleItem,
      draftAction: "Ask legal to review",
      status: "pending",
    });

    const { PATCH } = await import("@/app/api/inbox/[id]/route");
    const response = await PATCH(
      new Request(
        "http://localhost:3000/api/inbox/33333333-3333-4333-8333-333333333333",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "edit",
            draftAction: "Ask legal to review",
          }),
        },
      ),
      { params: Promise.resolve({ id: "33333333-3333-4333-8333-333333333333" }) },
    );

    expect(response.status).toBe(200);
    expect(reviewTriageItem).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333333",
      { action: "edit", draftAction: "Ask legal to review" },
    );
  });

  it("runs a scan and triages new mentions", async () => {
    runInboxScan.mockResolvedValue({
      scan: {
        watchlistId: "11111111-1111-4111-8111-111111111111",
        fetched: 2,
        inserted: 2,
        duplicates: 0,
      },
      triaged: 2,
      mentionIds: [
        "22222222-2222-4222-8222-222222222222",
        "55555555-5555-4555-8555-555555555555",
      ],
    });

    const { POST } = await import("@/app/api/inbox/scan/route");
    const response = await POST(
      new Request("http://localhost:3000/api/inbox/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlistId: "11111111-1111-4111-8111-111111111111",
        }),
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(runInboxScan).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(payload.triaged).toBe(2);
  });
});
