import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InboxPanel } from "@/app/inbox-panel";

const watchlist = {
  id: "11111111-1111-4111-8111-111111111111",
  brandName: "Acme",
};

const inboxItem = {
  id: "33333333-3333-4333-8333-333333333333",
  category: "brand_abuse",
  severity: "high",
  confidence: 0.92,
  evidenceQuote: "Visit acme-login.example for support",
  reasoning: "Lookalike login page.",
  draftAction: "Queue takedown review",
  status: "pending",
  mention: {
    source: "reddit",
    url: "https://www.reddit.com/r/acme/comments/abc",
    title: "Acme support",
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
    },
  ],
};

function jsonResponse(body: unknown, ok = true) {
  return {
    ok,
    json: async () => body,
  };
}

describe("InboxPanel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders quoted evidence and an expandable agent trace", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/watchlists") {
          return jsonResponse({ watchlists: [watchlist] });
        }
        if (url.startsWith("/api/inbox")) {
          return jsonResponse({ items: [inboxItem] });
        }
        throw new Error(`Unexpected fetch: ${url}`);
      }),
    );

    const user = userEvent.setup();
    render(<InboxPanel />);

    expect(
      await screen.findByRole("heading", { name: "Triage Inbox" }),
    ).toBeDefined();
    expect(
      await screen.findByText("Visit acme-login.example for support"),
    ).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Show Agent Trace" }));

    expect(screen.getByText("Model: claude-haiku-5-5")).toBeDefined();
    expect(
      screen.getByText("Tools called: check_domain_authenticity"),
    ).toBeDefined();
    expect(screen.getByText("Latency: 850 ms")).toBeDefined();
    expect(screen.getByText("USD cost: $0.000032")).toBeDefined();
  });

  it("filters by category and severity", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/watchlists") {
        return jsonResponse({ watchlists: [watchlist] });
      }
      if (url.startsWith("/api/inbox")) {
        return jsonResponse({ items: [inboxItem] });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<InboxPanel />);
    await screen.findByText("Visit acme-login.example for support");

    await user.selectOptions(screen.getByLabelText("Category"), "brand_abuse");
    await user.selectOptions(screen.getByLabelText("Severity"), "high");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/inbox?category=brand_abuse&severity=high&status=pending",
      );
    });
  });

  it("runs a scan and approves an item", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/watchlists") {
        return jsonResponse({ watchlists: [watchlist] });
      }
      if (url === "/api/inbox/scan" && init?.method === "POST") {
        return jsonResponse({
          scan: { inserted: 1 },
          triaged: 1,
        });
      }
      if (url.startsWith("/api/inbox/") && init?.method === "PATCH") {
        return jsonResponse({ item: { ...inboxItem, status: "approved" } });
      }
      if (url.startsWith("/api/inbox")) {
        return jsonResponse({ items: [inboxItem] });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<InboxPanel />);
    await screen.findByText("Visit acme-login.example for support");

    await user.click(screen.getByRole("button", { name: "Run Scan" }));
    expect(
      await screen.findByText(
        "Scan complete. 1 new mention(s) and 1 item(s) queued for review.",
      ),
    ).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/inbox/33333333-3333-4333-8333-333333333333",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ action: "approve" }),
        }),
      );
    });
  });
});
