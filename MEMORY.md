# Change log — Borsa Auto

Dated log of meaningful changes, **newest first**. Claude appends an entry at the end of any
turn that changed code (rule in `CLAUDE.md`). Read the top few entries at the start of a
session to see what recently happened.

Format: `## YYYY-MM-DD — summary`, then bullets for what changed, which files, and anything a
future session would get wrong without knowing it. Terse and factual. Include the commit hash
once the change is committed.

---

## 2026-07-19 — Local .env, launch config, first commit of tooling to main

- Created `.env` (gitignored) with `VITE_SUPABASE_URL` + anon key, fetched via the Supabase
  connector — the anon key is publishable-by-design. `npm run dev` now shows live data
  locally; verified visually (RESULTS tab renders real rows). Recreate `.env` from
  `docs/PROJECT.md` if lost.
- Added `.claude/launch.json` (dev server on port 8080) for browser preview.
- Committed and pushed to `main`: docs restructure, changelog, hooks, smoke tests,
  playwright config. Push auto-deploys to Vercel; `npm run build` verified green first.
- Deleted `CLAUDE.md.local-backup` (fully superseded by the merged CLAUDE.md).

## 2026-07-19 — Documented pipeline failure modes in docs/PROJECT.md

- No code changed. Expanded the Data pipeline section with the July 13–19 incident learnings
  (fixed in a separate Claude session): Make's "Upsert" module is a plain INSERT (Ignore error
  handler now skips duplicate URLs), `maxErrors: 3` auto-deactivates the scenario, the DB
  trigger derives year/make/model from URL slugs because the Apify actor degraded, non-vehicle
  rows are tagged `bringatrailer-non-vehicle`, and Supabase free tier auto-pauses after ~7 idle
  days. Weekly health check: scheduled task `borsa-auto-data-pipeline-review` (Wed 9:07am).
- Verified live via connectors: scenario active on 15-min schedule with Ignore handler in
  blueprint; 58 rows, 0 vehicle rows missing fields, 0 duplicate URLs, latest insert 23:20 UTC.

## 2026-07-19 — Verification hooks + Playwright smoke tests

- Added Claude Code Stop hook (`.claude/settings.json`, scripts in `.claude/hooks/`): after any
  turn where Claude edited `.ts`/`.tsx` files, runs `npx tsc --noEmit` (whole repo) and eslint
  on the edited files only; failures block the stop and feed errors back to Claude.
  Lint is per-file because the repo has ~26 pre-existing eslint errors (cleanup task pending).
- Added `tests/smoke.spec.ts` (4 tests: dashboard redirect+render, brand page, garage, auctions
  RESULTS tab showing Supabase-backed rows). Tests are hermetic: `playwright.config.ts` now has
  a `webServer` block that boots vite with dummy `VITE_SUPABASE_*` env vars, and tests stub
  `**/rest/v1/auctions**` via `page.route` — no `.env` or real database needed. Run with
  `npx playwright test`. Gotchas: the Supabase results table is on the RESULTS tab (default tab
  is LIVE); the results query filters `sold_date` to the last 90 days, so stub rows need recent
  dates; "$85,000" appears in both stats and table (use `getByRole("cell", ...)`).
- Ran `npm install` — node_modules was stale after pulling `8622a04` (missing
  `@supabase/supabase-js`); installed Playwright Chromium.
- `.gitignore`: added `.claude/settings.local.json`, `.claude/.pending-check`, `test-results/`,
  `playwright-report/`.

## 2026-07-19 — Docs restructure: lean CLAUDE.md + docs/PROJECT.md

- Rewrote `CLAUDE.md` per Anthropic best practices (short, rules-only, always-loaded).
- Moved deep reference content (DB schema, Apify/Make pipeline, service IDs, key decisions)
  from the old long CLAUDE.md into `docs/PROJECT.md` — linked, not `@`-imported, so it doesn't
  load every session.
- Converted this file from mixed notes into a newest-first change log; change-log rule in
  CLAUDE.md updated to match.
- `CLAUDE.md.local-backup` (pre-merge local rules doc) is now fully superseded — safe to delete.

## 2026-07-19 — Synced with GitHub; merged CLAUDE.md versions

- Fast-forwarded `main` to `8622a04` after removing a stale `.git/index.lock`.
- Remote commit shipped its own CLAUDE.md (project/infra doc) which conflicted with the local
  untracked rules-focused CLAUDE.md; the two were merged (then restructured, see entry above).

## 2026-06-26 — Live Supabase data on auctions list (`8622a04`)

- `src/pages/LiveAuctions.tsx`: auction *results* section now fetches from the Supabase
  `auctions` table via TanStack React Query; live/upcoming section still uses mock data.
- Added `src/integrations/supabase/client.ts` (reads `VITE_SUPABASE_URL` /
  `VITE_SUPABASE_ANON_KEY`). **No `.env` is checked in** — live data works on Vercel but a local
  `.env` must be created by hand for `npm run dev` to show real data.
- Added `vercel.json`; Playwright config/fixture updates; `package.json` dependency bump.
- This commit also added the long project-context CLAUDE.md (content since moved to
  `docs/PROJECT.md`).

## 2026-04-13 — Brand pages (`9da9439` and predecessors)

- Added `/brand/:make` route (`src/pages/BrandPage.tsx`): header, dynamic stats, multi-line
  price-history chart, per-model grid.
- Added `BrandMeta` / `brandMeta` to `src/data/mockData.ts` (country, founded, segment,
  insight, notable sales).
- Heat-map tiles, dashboard search results, and CarDetail breadcrumbs link to brand pages.

## 2026-04-13 — Functional dashboard search (`c0353b1` and predecessors)

- Dashboard search wired up against mock data (several iterative commits).

## 2026-04-13 — Initial scaffold

- Project scaffolded with Lovable.dev (React 18 + Vite + Tailwind + shadcn/ui), then
  transitioned to Claude Code for development. `bun.lock*` files are stale Lovable leftovers —
  the project uses npm.

<!-- New entries go directly below the --- divider above (newest first). -->
