import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WatchlistsPanel } from "@/app/watchlists-panel";

describe("WatchlistsPanel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists watchlists returned by the API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          watchlists: [
            {
              id: "watchlist-1",
              brandName: "Acme",
              officialDomains: ["acme.com"],
              keywords: ["acme login"],
              createdAt: "2026-12-23T00:00:00.000Z",
            },
          ],
        }),
      }),
    );

    render(<WatchlistsPanel />);

    expect(
      await screen.findByRole("heading", { name: "Watchlists" }),
    ).toBeDefined();
    expect(await screen.findByText("Acme")).toBeDefined();
    expect(screen.getByText("Domains: acme.com")).toBeDefined();
  });

  it("creates a watchlist from the form", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ watchlists: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          watchlist: {
            id: "watchlist-2",
            brandName: "Acme",
            officialDomains: ["acme.com"],
            keywords: ["acme login"],
            createdAt: "2026-12-23T00:00:00.000Z",
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          watchlists: [
            {
              id: "watchlist-2",
              brandName: "Acme",
              officialDomains: ["acme.com"],
              keywords: ["acme login"],
              createdAt: "2026-12-23T00:00:00.000Z",
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<WatchlistsPanel />);

    await screen.findByText("No watchlists yet.");

    await user.type(screen.getByLabelText("Brand name"), "Acme");
    await user.type(screen.getByLabelText("Official domains"), "acme.com");
    await user.type(screen.getByLabelText("Keywords"), "acme login");
    await user.click(screen.getByRole("button", { name: "Create watchlist" }));

    await waitFor(() => {
      expect(screen.getByText("Acme")).toBeDefined();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/watchlists",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
