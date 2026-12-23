"use client";

import { FormEvent, useEffect, useState } from "react";

type Watchlist = {
  id: string;
  brandName: string;
  officialDomains: string[];
  keywords: string[];
  createdAt: string;
};

type WatchlistsResponse = {
  watchlists?: Watchlist[];
  error?: string;
};

type CreateWatchlistResponse = {
  watchlist?: Watchlist;
  error?: string;
};

export function WatchlistsPanel() {
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [brandName, setBrandName] = useState("");
  const [officialDomains, setOfficialDomains] = useState("");
  const [keywords, setKeywords] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  async function fetchWatchlists(): Promise<Watchlist[]> {
    const response = await fetch("/api/watchlists");
    const payload = (await response.json()) as WatchlistsResponse;

    if (!response.ok) {
      throw new Error(payload.error ?? "Failed to load watchlists");
    }

    return payload.watchlists ?? [];
  }

  async function loadWatchlists() {
    setIsLoading(true);
    setError(null);

    try {
      setWatchlists(await fetchWatchlists());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load watchlists",
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitialWatchlists() {
      try {
        const items = await fetchWatchlists();
        if (!cancelled) {
          setWatchlists(items);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Failed to load watchlists",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadInitialWatchlists();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName,
          officialDomains,
          keywords,
        }),
      });
      const payload = (await response.json()) as CreateWatchlistResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to create watchlist");
      }

      setBrandName("");
      setOfficialDomains("");
      setKeywords("");
      await loadWatchlists();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to create watchlist",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Brand Signal Agent
        </p>
        <h1 className="text-3xl font-semibold text-zinc-950">Watchlists</h1>
        <p className="text-zinc-600">
          Create a brand watchlist with official domains and keywords to monitor.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Brand name
          <input
            required
            value={brandName}
            onChange={(event) => setBrandName(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal text-zinc-950"
            placeholder="Acme"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Official domains
          <input
            value={officialDomains}
            onChange={(event) => setOfficialDomains(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal text-zinc-950"
            placeholder="acme.com, acme.io"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Keywords
          <input
            value={keywords}
            onChange={(event) => setKeywords(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal text-zinc-950"
            placeholder="acme login, acme support"
          />
        </label>

        <button
          type="submit"
          disabled={isSaving}
          className="w-fit rounded-md bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {isSaving ? "Saving..." : "Create watchlist"}
        </button>
      </form>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-zinc-950">Existing watchlists</h2>
        {isLoading ? (
          <p className="text-sm text-zinc-600">Loading watchlists...</p>
        ) : watchlists.length === 0 ? (
          <p className="text-sm text-zinc-600">No watchlists yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {watchlists.map((watchlist) => (
              <li
                key={watchlist.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
              >
                <p className="font-medium text-zinc-950">{watchlist.brandName}</p>
                <p className="mt-1 text-sm text-zinc-600">
                  Domains: {watchlist.officialDomains.join(", ") || "None"}
                </p>
                <p className="text-sm text-zinc-600">
                  Keywords: {watchlist.keywords.join(", ") || "None"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
