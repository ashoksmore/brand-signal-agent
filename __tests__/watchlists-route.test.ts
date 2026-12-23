import { beforeEach, describe, expect, it, vi } from "vitest";

const listWatchlists = vi.fn();
const createWatchlist = vi.fn();

vi.mock("@/lib/watchlists", () => ({
  listWatchlists,
  createWatchlist,
}));

describe("/api/watchlists", () => {
  beforeEach(() => {
    listWatchlists.mockReset();
    createWatchlist.mockReset();
  });

  it("returns watchlists from GET", async () => {
    listWatchlists.mockResolvedValue([
      {
        id: "watchlist-1",
        brandName: "Acme",
        officialDomains: ["acme.com"],
        keywords: ["acme login"],
        createdAt: "2026-12-23T00:00:00.000Z",
      },
    ]);

    const { GET } = await import("@/app/api/watchlists/route");
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.watchlists).toHaveLength(1);
    expect(payload.watchlists[0].brandName).toBe("Acme");
  });

  it("creates a watchlist from POST", async () => {
    createWatchlist.mockResolvedValue({
      id: "watchlist-2",
      brandName: "Acme",
      officialDomains: ["acme.com"],
      keywords: ["acme login"],
      createdAt: "2026-12-23T00:00:00.000Z",
    });

    const { POST } = await import("@/app/api/watchlists/route");
    const response = await POST(
      new Request("http://localhost:3000/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: "Acme",
          officialDomains: "acme.com",
          keywords: "acme login",
        }),
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(createWatchlist).toHaveBeenCalledWith({
      brandName: "Acme",
      officialDomains: ["acme.com"],
      keywords: ["acme login"],
    });
    expect(payload.watchlist.brandName).toBe("Acme");
  });

  it("rejects invalid POST payloads", async () => {
    const { POST } = await import("@/app/api/watchlists/route");
    const response = await POST(
      new Request("http://localhost:3000/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officialDomains: ["acme.com"] }),
      }),
    );

    expect(response.status).toBe(400);
    expect(createWatchlist).not.toHaveBeenCalled();
  });
});
