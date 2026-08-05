# CLAUDE.md — Borsa Auto

Bloomberg-style market intelligence for collector cars. React 18 + Vite + Tailwind + shadcn/ui,
Supabase backend, Vercel hosting (auto-deploys on push to `main`). Live at
https://borsa-auto.vercel.app.

Deep reference — DB schema, Apify/Make data pipeline, service IDs, roadmap, key decisions —
lives in `docs/PROJECT.md`. Read it before touching the pipeline, database, or deployment.
Recent history lives in `MEMORY.md` — read the top few entries at the start of a session.

## Change log — required

**Append a dated entry to `MEMORY.md` before finishing any turn in which you changed code.**
Newest first, directly under the `---` divider. Format: `## YYYY-MM-DD — summary`, then bullets
for what changed, which files, and anything a future session would get wrong without knowing
it. Terse and factual.

## Commands

```bash
npm run dev    npm run build    npm run lint
npm test       npx tsc --noEmit        # unit tests are vitest
npx playwright test                    # browser smoke tests — hermetic, boots vite itself
```

Use **npm**, not bun — the `bun.lock*` files are stale leftovers from Lovable.

## Current state

- Only `src/pages/LiveAuctions.tsx` (results section) reads live Supabase data. Every other
  page/component still imports `src/data/mockData.ts`. Replacing mock with live data is the
  active milestone — update this section as pages get wired.
- No `.env` is checked in. Local dev needs `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`
  (see `docs/PROJECT.md`) to show real data; without them live queries fail silently.

## Rules

- All Supabase reads go through TanStack React Query and the shared client
  (`src/integrations/supabase/client.ts`). Follow the pattern in `src/pages/LiveAuctions.tsx`.
- RLS gotcha: tables with RLS enabled but no read policy return **zero rows silently** on the
  anon key. Check policies before wiring the frontend to a table.
- Run `npx tsc --noEmit` and `npm run lint` after a series of edits and show the output.
  `strict` and `strictNullChecks` are `false`, so tsc catches less than usual. A Stop hook
  (`.claude/hooks/verify.sh`) also enforces typecheck (whole repo) + lint (edited files only —
  there is pre-existing lint debt) at the end of every turn that edited TS files.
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
