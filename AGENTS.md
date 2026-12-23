# Brand Signal Agent

## Project
Brand Signal Agent (`brand-signal-agent`) is an AI signal and brand triage agent. It monitors public sources (Reddit, Hacker News, public web pages via Playwright), filters noise with a bounded LLM agent, and queues high-signal alerts (brand abuse/lookalikes, product bugs, buying-intent leads) for human-in-the-loop approval.

## Stack
- Next.js (App Router)
- TypeScript (strict)
- Tailwind CSS
- PostgreSQL (Neon) + Drizzle ORM
- Anthropic Claude API (`@anthropic-ai/sdk`)
- Zod
- Playwright
- Vitest
- ESLint

## Postgres Schema (5 Tables)
1. `watchlists`: `id`, `brand_name`, `official_domains` (text[]), `keywords` (text[]), `created_at`
2. `raw_mentions`: `id`, `watchlist_id`, `source`, `external_id`, `url`, `content_hash` (unique), `title`, `body`, `author`, `fetched_at`
3. `triage_items`: `id`, `mention_id`, `category` (`brand_abuse` | `bug_report` | `buying_intent` | `noise`), `severity` (`low` | `medium` | `high`), `confidence` (real), `evidence_quote`, `reasoning`, `draft_action`, `status` (`pending` | `approved` | `dismissed`), `reviewed_at`
4. `agent_traces`: `id`, `triage_item_id`, `model`, `tool_calls_json`, `input_tokens`, `output_tokens`, `latency_ms`, `cost_usd`, `created_at`
5. `eval_runs`: `id`, `prompt_version`, `model`, `total_cases`, `precision`, `recall`, `schema_pass_rate`, `p95_latency_ms`, `cost_per_100`, `created_at`

## Agent Guardrails
- Implement a common `SourceAdapter` interface for `reddit`, `hackernews`, and `playwright`. Deduplicate every mention on `content_hash`.
- Use 3 bounded deterministic tools, with a maximum of 3 tool calls per item:
  - `fetch_page_context`
  - `check_domain_authenticity`
  - `search_prior_incidents`
- Tiered model routing: run Claude Haiku by default; escalate to Claude Sonnet only when confidence < 0.75 or severity is `high`.
- Strict Zod validation on agent outputs, with at most 1 retry on malformed JSON.
- Human-in-the-loop: never auto-post or execute external actions without explicit approval in the UI.
- Log model, tool calls, tokens, latency, and USD cost to `agent_traces` for every run.

## Engineering Standards
- Always run `npm run lint`, `npm run typecheck`, and `npm test` before finishing any milestone.
- Mock LLM calls in unit tests. Hit the live API only in `npm run eval` or manual scans.
- Never commit secrets.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

