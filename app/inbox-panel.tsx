"use client";

import { useEffect, useMemo, useState } from "react";

type Watchlist = {
  id: string;
  brandName: string;
};

type InboxTrace = {
  id: string;
  model: string;
  toolCallsJson: unknown;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
};

type InboxItem = {
  id: string;
  category: "brand_abuse" | "bug_report" | "buying_intent" | "noise";
  severity: "low" | "medium" | "high";
  confidence: number;
  evidenceQuote: string | null;
  reasoning: string | null;
  draftAction: string | null;
  status: "pending" | "approved" | "dismissed";
  mention: {
    source: string;
    url: string;
    title: string | null;
    brandName: string;
  };
  traces: InboxTrace[];
};

const CATEGORIES = ["brand_abuse", "bug_report", "buying_intent", "noise"] as const;
const SEVERITIES = ["low", "medium", "high"] as const;

function formatToolCalls(toolCallsJson: unknown): string {
  if (!Array.isArray(toolCallsJson) || toolCallsJson.length === 0) {
    return "None";
  }

  return toolCallsJson
    .map((call) => {
      if (call && typeof call === "object" && "name" in call) {
        return String(call.name);
      }
      return "unknown";
    })
    .join(", ");
}

export function InboxPanel() {
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [selectedWatchlistId, setSelectedWatchlistId] = useState("");
  const [items, setItems] = useState<InboxItem[]>([]);
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("pending");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftAction, setDraftAction] = useState("");
  const [editCategory, setEditCategory] =
    useState<(typeof CATEGORIES)[number]>("noise");
  const [editSeverity, setEditSeverity] =
    useState<(typeof SEVERITIES)[number]>("low");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (severity) params.set("severity", severity);
    if (status) params.set("status", status);
    const encoded = params.toString();
    return encoded ? `/api/inbox?${encoded}` : "/api/inbox";
  }, [category, severity, status]);

  async function loadInbox() {
    const response = await fetch(query);
    const payload = (await response.json()) as {
      items?: InboxItem[];
      error?: string;
    };
    if (!response.ok) {
      throw new Error(payload.error ?? "Failed to load inbox");
    }
    setItems(payload.items ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadWatchlists() {
      try {
        const response = await fetch("/api/watchlists");
        const payload = (await response.json()) as {
          watchlists?: Watchlist[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to load watchlists");
        }
        if (!cancelled) {
          const nextWatchlists = payload.watchlists ?? [];
          setWatchlists(nextWatchlists);
          setSelectedWatchlistId(
            (current) => current || nextWatchlists[0]?.id || "",
          );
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
      }
    }

    void loadWatchlists();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadFilteredInbox() {
      setIsLoading(true);
      try {
        const response = await fetch(query);
        const payload = (await response.json()) as {
          items?: InboxItem[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to load inbox");
        }
        if (!cancelled) {
          setItems(payload.items ?? []);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Failed to load inbox",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadFilteredInbox();
    return () => {
      cancelled = true;
    };
  }, [query]);

  async function handleScan() {
    if (!selectedWatchlistId) {
      setError("Create a watchlist before running a scan");
      return;
    }

    setIsScanning(true);
    setError(null);
    setNotice(null);

    try {
      const scanResponse = await fetch("/api/inbox/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchlistId: selectedWatchlistId }),
      });
      const scanPayload = (await scanResponse.json()) as {
        scan?: { inserted?: number };
        triaged?: number;
        error?: string;
      };
      if (!scanResponse.ok) {
        throw new Error(scanPayload.error ?? "Scan failed");
      }

      await loadInbox();
      setNotice(
        `Scan complete. ${scanPayload.scan?.inserted ?? 0} new mention(s) and ${scanPayload.triaged ?? 0} item(s) queued for review.`,
      );
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Scan failed");
    } finally {
      setIsScanning(false);
    }
  }

  async function reviewItem(
    id: string,
    body: Record<string, string>,
  ): Promise<void> {
    setError(null);
    const response = await fetch(`/api/inbox/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      throw new Error(payload.error ?? "Failed to update triage item");
    }
    setEditingId(null);
    await loadInbox();
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">
          Brand Signal Agent
        </p>
        <h1 className="text-3xl font-semibold text-zinc-950">Triage Inbox</h1>
        <p className="text-zinc-600">
          Review pending alerts. Approve, edit, or dismiss updates Postgres only
          and never sends anything externally.
        </p>
      </header>

      <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm md:flex-row md:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-zinc-800">
          Watchlist
          <select
            value={selectedWatchlistId}
            onChange={(event) => setSelectedWatchlistId(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
          >
            {watchlists.length === 0 ? (
              <option value="">No watchlists yet</option>
            ) : (
              watchlists.map((watchlist) => (
                <option key={watchlist.id} value={watchlist.id}>
                  {watchlist.brandName}
                </option>
              ))
            )}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={isScanning}
          className="rounded-md bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {isScanning ? "Scanning..." : "Run Scan"}
        </button>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Category
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Severity
          <select
            value={severity}
            onChange={(event) => setSeverity(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
          >
            <option value="">All severities</option>
            {SEVERITIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
          >
            <option value="">All statuses</option>
            <option value="pending">pending</option>
            <option value="approved">approved</option>
            <option value="dismissed">dismissed</option>
          </select>
        </label>
      </section>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-zinc-600">Loading inbox...</p>
      ) : items.length === 0 ? (
        error ? null : (
          <p className="text-sm text-zinc-600">No triage items match these filters.</p>
        )
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                <span>{item.mention.brandName}</span>
                <span>{item.category}</span>
                <span>{item.severity}</span>
                <span>{item.status}</span>
                <span>{Math.round(item.confidence * 100)}% confidence</span>
              </div>
              <h2 className="mt-2 text-lg font-semibold text-zinc-950">
                {item.mention.title ?? "Untitled mention"}
              </h2>
              <a
                href={item.mention.url}
                className="text-sm text-zinc-600 underline"
                target="_blank"
                rel="noreferrer"
              >
                {item.mention.source} source
              </a>
              <blockquote className="mt-3 border-l-4 border-zinc-300 pl-3 text-sm italic text-zinc-700">
                {item.evidenceQuote || "No evidence quote provided."}
              </blockquote>
              <p className="mt-3 text-sm text-zinc-700">{item.reasoning}</p>
              <p className="mt-2 text-sm text-zinc-800">
                Draft action: {item.draftAction || "None"}
              </p>

              <button
                type="button"
                onClick={() =>
                  setExpandedId((current) => (current === item.id ? null : item.id))
                }
                className="mt-4 text-sm font-medium text-zinc-950 underline"
              >
                {expandedId === item.id ? "Hide Agent Trace" : "Show Agent Trace"}
              </button>

              {expandedId === item.id ? (
                <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-700">
                  {item.traces.length === 0 ? (
                    <p>No agent traces recorded.</p>
                  ) : (
                    item.traces.map((trace) => (
                      <div key={trace.id} className="mb-3 last:mb-0">
                        <p>Model: {trace.model}</p>
                        <p>Tools called: {formatToolCalls(trace.toolCallsJson)}</p>
                        <p>Latency: {trace.latencyMs} ms</p>
                        <p>USD cost: ${trace.costUsd.toFixed(6)}</p>
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              {editingId === item.id ? (
                <form
                  className="mt-4 flex flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void reviewItem(item.id, {
                      action: "edit",
                      draftAction,
                      category: editCategory,
                      severity: editSeverity,
                    }).catch((reviewError: unknown) => {
                      setError(
                        reviewError instanceof Error
                          ? reviewError.message
                          : "Failed to edit triage item",
                      );
                    });
                  }}
                >
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Edit draft action
                    <textarea
                      value={draftAction}
                      onChange={(event) => setDraftAction(event.target.value)}
                      className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Edit category
                    <select
                      value={editCategory}
                      onChange={(event) =>
                        setEditCategory(
                          event.target.value as (typeof CATEGORIES)[number],
                        )
                      }
                      className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
                    >
                      {CATEGORIES.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Edit severity
                    <select
                      value={editSeverity}
                      onChange={(event) =>
                        setEditSeverity(
                          event.target.value as (typeof SEVERITIES)[number],
                        )
                      }
                      className="rounded-md border border-zinc-300 px-3 py-2 font-normal"
                    >
                      {SEVERITIES.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="w-fit rounded-md bg-zinc-950 px-3 py-2 text-sm text-white"
                  >
                    Save edit
                  </button>
                </form>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void reviewItem(item.id, { action: "approve" }).catch(
                      (reviewError: unknown) => {
                        setError(
                          reviewError instanceof Error
                            ? reviewError.message
                            : "Failed to approve triage item",
                        );
                      },
                    )
                  }
                  className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setDraftAction(item.draftAction ?? "");
                    setEditCategory(item.category);
                    setEditSeverity(item.severity);
                  }}
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void reviewItem(item.id, { action: "dismiss" }).catch(
                      (reviewError: unknown) => {
                        setError(
                          reviewError instanceof Error
                            ? reviewError.message
                            : "Failed to dismiss triage item",
                        );
                      },
                    )
                  }
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium"
                >
                  Dismiss
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
