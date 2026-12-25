import Link from "next/link";
import { WatchlistsPanel } from "../watchlists-panel";

export default function WatchlistsPage() {
  return (
    <main className="min-h-screen bg-zinc-50">
      <nav className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl gap-4 px-6 py-3 text-sm font-medium">
          <Link href="/">Triage Inbox</Link>
          <Link href="/watchlists">Watchlists</Link>
        </div>
      </nav>
      <WatchlistsPanel />
    </main>
  );
}
