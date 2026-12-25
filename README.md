# Brand Signal Agent

Brand Signal Agent (`brand-signal-agent`) is an AI signal and brand triage agent. It monitors public sources (Reddit, Hacker News, public web pages via Playwright), filters noise with a bounded LLM agent, and queues high-signal alerts (brand abuse/lookalikes, product bugs, buying-intent leads) for human-in-the-loop approval.

## Architecture

The app is a Next.js (App Router) project in TypeScript (strict) with Tailwind CSS. Mentions are stored in PostgreSQL (Neon) through Drizzle ORM. Claude, via `@anthropic-ai/sdk`, classifies each item; Zod validates structured outputs. Playwright fetches public pages. Vitest covers unit tests, and ESLint keeps the codebase consistent.

### Data model

| Table | Purpose |
| --- | --- |
| `watchlists` | Brand names, official domains, and keywords to monitor |
| `raw_mentions` | Deduplicated source items keyed by `content_hash` |
| `triage_items` | Category, severity, confidence, draft action, and review status |
| `agent_traces` | Model, tool calls, tokens, latency, and USD cost per run |
| `eval_runs` | Prompt-version metrics from the eval harness |

### Agent pipeline

1. Source adapters (`reddit`, `hackernews`, `playwright`) implement a common `SourceAdapter` interface and deduplicate on `content_hash`.
2. Each item may use at most 3 bounded tools: `fetch_page_context`, `check_domain_authenticity`, and `search_prior_incidents`.
3. Claude Haiku runs by default. Claude Sonnet is used only when confidence is below 0.75 or severity is `high`.
4. Agent outputs are validated with Zod. Malformed JSON gets at most 1 retry.
5. Drafted replies and escalations stay `pending` until a human approves them in the UI. The agent never auto-posts or executes external actions.
6. Every run logs model, tool calls, tokens, latency, and USD cost to `agent_traces`.

The current milestone includes the Next.js scaffold, Drizzle schema, `/api/watchlists` GET/POST, a watchlists page, source adapters, `POST /api/scan`, a bounded triage agent exposed at `POST /api/triage`, a Triage Inbox UI with scan, filters, traces, and human review, and a 60-case eval harness.

## Evaluation Results

`npm run eval` scores the 60-case labeled dataset in `data/eval-cases.json`. Precision and recall are macro-averaged across `brand_abuse`, `bug_report`, `buying_intent`, and `noise`. Schema pass rate is the share of cases whose accepted model output passed Zod validation. The command prints a Markdown table and saves the run to `eval_runs`.

| Prompt Version | Precision | Recall | Schema Pass Rate | p95 Latency | Cost / 100 Mentions |
| --- | --- | --- | --- | --- | --- |
| — | — | — | — | — | — |

## Local Setup

1. Copy the example environment file and fill in real values. Never commit secrets.

```bash
cp .env.example .env.local
```

2. Required variables:

- `DATABASE_URL` — Neon PostgreSQL connection string
- `ANTHROPIC_API_KEY` — Anthropic API key
- `NEXT_PUBLIC_APP_URL` — local app URL (`http://localhost:3000`)

3. Install dependencies, apply the schema, and start the app:

```bash
npm install
npm run db:push
npm run lint
npm run typecheck
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the Triage Inbox, or [http://localhost:3000/watchlists](http://localhost:3000/watchlists) to create and list watchlists. Use **Run Scan** to fetch public mentions, triage them, and queue pending items for review. Approve, Edit, and Dismiss update `triage_items.status` in Postgres only; the app never auto-posts or sends anything externally.

Scan a watchlist after it exists:

```bash
curl -X POST http://localhost:3000/api/scan \
  -H "Content-Type: application/json" \
  -d '{"watchlistId":"<watchlist-uuid>"}'
```

Reddit and Hacker News scans use public HTTP APIs. Playwright scans fetch official watchlist domains with a timeout and character cap. Repeat scans skip mentions already stored under the same `content_hash`.

Triage a stored mention:

```bash
curl -X POST http://localhost:3000/api/triage \
  -H "Content-Type: application/json" \
  -d '{"mentionId":"<mention-uuid>"}'
```

The agent runs Claude Haiku by default, escalates to Sonnet when confidence is below 0.75 or severity is `high`, and stores every result as `pending` for human review.

Review a queued item:

```bash
curl -X PATCH http://localhost:3000/api/inbox/<triage-item-uuid> \
  -H "Content-Type: application/json" \
  -d '{"action":"approve"}'
```


Run the live eval harness after `DATABASE_URL` and `ANTHROPIC_API_KEY` are set:

```bash
npm run eval
```

Unit tests mock LLM calls. Use `npm run eval` or a manual scan when you need the live Claude API. GitHub Actions runs lint, typecheck, and unit tests on every pull request. Use the workflow's manual dispatch to run `npm run eval` with repository secrets.

## License & Copyright

Copyright (c) 2026 Ashok S. More. All rights reserved. This repository is public for portfolio and review purposes only; no license is granted to copy, modify, or redistribute the code.
