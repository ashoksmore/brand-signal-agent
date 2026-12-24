import { beforeEach, describe, expect, it, vi } from "vitest";

const scanWatchlist = vi.fn();

vi.mock("@/lib/scan", async () => {
  const actual = await vi.importActual<typeof import("@/lib/scan")>("@/lib/scan");
  return {
    ...actual,
    scanWatchlist,
  };
});

describe("/api/scan", () => {
  beforeEach(() => {
    scanWatchlist.mockReset();
  });

  it("scans a watchlist from POST", async () => {
    scanWatchlist.mockResolvedValue({
      watchlistId: "11111111-1111-4111-8111-111111111111",
      fetched: 2,
      inserted: 2,
      duplicates: 0,
    });

    const { POST } = await import("@/app/api/scan/route");
    const response = await POST(
      new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlistId: "11111111-1111-4111-8111-111111111111",
        }),
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.inserted).toBe(2);
    expect(scanWatchlist).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("rejects an invalid watchlist id", async () => {
    const { POST } = await import("@/app/api/scan/route");
    const response = await POST(
      new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchlistId: "not-a-uuid" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(scanWatchlist).not.toHaveBeenCalled();
  });
});
