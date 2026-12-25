import type { Watchlist } from "@/lib/db/schema";
import {
  hostnameFromUrl,
  isLookalikeHost,
  isOfficialHost,
  type ToolRuntime,
} from "@/lib/agent/tools";
import type { EvalCase } from "@/lib/eval/dataset";

export function createEvalToolRuntime(
  watchlist: Watchlist,
  evalCase: EvalCase,
): ToolRuntime {
  return {
    async fetchPageContext(url: string) {
      return {
        url,
        title: evalCase.title,
        text: [evalCase.title, evalCase.body].filter(Boolean).join("\n"),
        timeoutMs: 10_000,
        maxChars: 8_000,
      };
    },

    async checkDomainAuthenticity(url: string) {
      const host = hostnameFromUrl(url);
      const authentic = host
        ? isOfficialHost(host, watchlist.officialDomains)
        : false;
      const lookalike = host
        ? isLookalikeHost(host, watchlist.officialDomains, watchlist.brandName)
        : false;

      return {
        url,
        host,
        authentic,
        lookalike,
        officialDomains: watchlist.officialDomains,
      };
    },

    async searchPriorIncidents(watchlistId: string, query: string) {
      return { watchlistId, query, matches: [] };
    },
  };
}
