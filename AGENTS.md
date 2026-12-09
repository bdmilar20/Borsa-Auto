# AGENTS.md — Borsa Auto

Instructions for any coding agent working in this repo (Claude Code, Codex, Gemini CLI,
Buzz, Cursor). Tool-specific notes live in that tool's own file, e.g. `CLAUDE.md`.

Bloomberg-style market intelligence for collector cars. React 18 + Vite + Tailwind + shadcn/ui,
Supabase backend, Vercel hosting (auto-deploys on push to `main`). Live at
https://borsa-auto.vercel.app.

Deep reference — DB schema, data pipeline, service IDs, roadmap, key decisions —
lives in `docs/PROJECT.md`. Read it before touching the pipeline, database, or deployment.
Recent history lives in `MEMORY.md` — read the top few entries before starting work.

## Change log — required

**Append a dated entry to `MEMORY.md` whenever you change code.**
Newest first, directly under the `---` divider. Format: `## YYYY-MM-DD — summary`, then bullets
for what changed, which files, and anything a future session would get wrong without knowing
it. Terse and factual.

## Commands

```bash
npm run dev    npm run build    npm run lint
npm test       npm run typecheck       # unit tests are vitest; typecheck is tsc -b
npx playwright test                    # browser smoke tests — hermetic, boots vite itself
```

Use **npm**; `package-lock.json` is the only lockfile.

## Current state

- **Live:** Dashboard (headline Borsa Collector Car Index hero, movers, indexes, screener, heat map, search, snapshot, watchlist rail),
  car page (`/car/:make/:model`, the BaT model slug), brand page, and the results tab of
  `LiveAuctions.tsx`. Model prices come from the `model_price_stats` materialized view through
  `src/lib/auctionsQueries.ts`; mapping lives in `src/lib/marketModel.ts`, indexes in
  `src/lib/marketIndexes.ts`. The headline index is computed entirely in Postgres
  (`collector_car_index` view, see `docs/PROJECT.md`) and explained at `/methodology`. Monthly price = rolling 3-month median USD hammer price; gaps
  carry forward, nothing is interpolated. The view refreshes hourly via pg_cron, so new
  ingests take up to an hour to show.
- **Auth:** Supabase email + password. App routes sit behind `RequireAuth`
  (`src/components/auth/`); `/login`, `/update-password` and `/methodology` are public. The
  landing site (`src/landing/`) shows the live index and links to the app's login.
- **Still mock (no real data exists):** live/ending-soon auctions (`EndingSoonPanel`, LIVE and
  ENDING SOON tabs), Garage (owned cars and saved watchlists), the AppLayout market-news and
  upcoming-auctions sidebar, plans, and the car page's cost-of-ownership and value-impact cards
  (labelled illustrative). Brand pages use `brandMeta` only for country/founded/segment.
  Garage watchlist links use old mock ids and land on "Model not found".
- `auctions` is filled by `scripts/ingest/` from BaT's results endpoint; see `docs/PROJECT.md`
  → Data pipeline. Ingest needs `SUPABASE_SECRET_KEY` (an `sb_secret_` key) in `.env.local`
  (gitignored); it bypasses RLS and must never reach client code or a `VITE_` variable.
- No `.env` is checked in. Local dev needs `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`
  (see `docs/PROJECT.md`) to show real data; without them live queries fail silently.

## Rules

- All Supabase reads go through TanStack React Query and the shared client
  (`src/integrations/supabase/client.ts`). Follow the pattern in `src/pages/LiveAuctions.tsx`.
- RLS gotcha: tables with RLS enabled but no read policy return **zero rows silently** on the
  anon key. Check policies before wiring the frontend to a table.
- Run `npm run typecheck` and `npm run lint` after a series of edits and show the output.
  `strict` and `strictNullChecks` are `false`, so tsc catches less than usual. Plain `tsc --noEmit` checks nothing here (the root
  tsconfig only holds project references). Full-repo lint
  has pre-existing debt in generated UI; keep the files you touch clean.
- After changing a page or route, run `npx playwright test` — the smoke tests stub Supabase,
  so they need no `.env` and never touch the real database.
- `src/components/ui/*` is generated shadcn. Compose or wrap; don't hand-edit.
- `.lovable/plan.md` is the original spec and is partly stale — trust the code over the plan.
  Don't edit it.
- Mock data lives in `src/data/mockData.ts`. Price histories are **randomized at module
  load** — never snapshot-test or assert exact numbers against them.
- Every percentage change in the app is derived from a price history via
  `src/lib/marketMetrics.ts` (`changeOver` / `windowOf`). **Never hand-write a change value** —
  it will contradict the chart drawn beside it. Panels take a `RangeKey` prop rather than
  choosing their own window.
- Charts plotting more than one series get identity from `src/lib/seriesPalette.ts` (luminance
  and dash pattern). Green and red are reserved for up/down and must never encode series
  identity, status, sentiment, or anything else.
- Use the design tokens in `src/index.css` (`bg-surface`, `text-highlight`, `text-up`,
  `text-down`, `border-border`) and the `.section-label` / `.hero-number` utilities. Dark theme;
  bold price numbers are the hero element.
- **The palette is monotone.** Every grey is a pure neutral — no hue. `text-up` (green) and
  `text-down` (red) are the only colour in the system and mean *only* appreciation and
  depreciation; never use them for status, success, or emphasis. Use `text-highlight` (a light
  neutral, formerly the amber accent) for emphasis. No emoji in the UI.
- Ask before adding a dependency.

## Git

- Never push to `main`: it auto-deploys both Vercel projects. Work on a branch and open a PR.
- Commit subjects are imperative and under ~60 characters; the body, if any, says why in a few
  lines. PR descriptions are short: what changed, why, how it was verified. No filler.
