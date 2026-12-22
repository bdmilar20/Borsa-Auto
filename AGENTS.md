# AGENTS.md

Instructions for coding agents working in this repository (Claude Code, Codex, Gemini CLI,
Cursor and others). Tool-specific notes live in that tool's own file, such as `CLAUDE.md`.
The human overview is `README.md`.

Borsa Auto is market data for collector cars: React 18 + Vite + Tailwind + shadcn/ui, a
Supabase backend, Vercel hosting. Live at https://borsa-auto.vercel.app.

Read before you start:

- `docs/PROJECT.md` — schema, data pipeline, infrastructure IDs, operational gotchas. Read
  it before touching the pipeline, database or deployment.
- `docs/adr/` — why the data and index work the way they do. Don't reverse a decision there
  without writing a new ADR.
- `docs/data-sources.md` — sources beyond BaT, their terms and who to ask.
- `CHANGELOG.md` — what changed recently.

## How work is done here

This is a solo project built largely with coding agents. The owner usually names a problem,
not a solution ("the movers panel feels dead"); don't ask them to specify it for you.

1. **Research the standard first.** See how products in this space solve it (Bloomberg,
   Koyfin, TradingView, Hagerty, Classic.com, BaT) and prefer practitioner sources to
   listicles. Extend the reference table in `docs/plans/ui-overhaul.md` rather than
   starting over.
2. **Then solve it or answer it.** A change comes back finished: implemented, typechecked,
   linted, tested, committed on a branch, PR open. A question gets a short answer and an
   offer to make the change; don't edit files when asked a question.
3. **Do the whole job**, including dashboard work in Supabase, Vercel and GitHub. Hand the
   owner only logins, 2FA, secrets and spending decisions.
4. **Keep it free or near-free.** Prefer a one-time cost to a subscription, and check
   whether a cost is self-inflicted before proposing a paid fix.
5. **Flag blockers immediately**, with the exact fix, instead of working around them.

## Commands

```bash
npm run dev              # app on :8080 (npm run dev:landing for the landing site, :8081)
npm run typecheck        # tsc -b; plain `tsc --noEmit` checks nothing here
npm run lint             # whole repo, must pass
npm test                 # vitest
npx playwright test      # smoke tests; boots Vite itself and stubs Supabase
npm run build && npm run build:landing
```

Use npm; `package-lock.json` is the only lockfile. Ask before adding a dependency.

## Current state

- **Real data everywhere:** dashboard (headline index, segment indexes, movers, screener,
  heat map, snapshot, watchlist), car page (`/car/:make/:model`, keyed on `model_slug`),
  brand page, live and results auction tabs (`live_auctions`, `auctions`), garage and
  watchlists (the user's own `user_*` rows, local storage when signed out).
- **No mock data in the app.** Features with no data source were removed rather than faked
  (plans, notifications, price alerts, cost of ownership). Don't add a figure the data can't
  back; leave the feature out.
- **Auth:** Supabase (Google, GitHub, email code; optional TOTP). App routes sit behind
  `RequireAuth` (`src/components/auth/`); `/login`, `/auth/callback`, `/methodology`, `/data`
  and `/research` are public.
- **Data:** `scripts/ingest/` fills `auctions` and `live_auctions` from BaT. Prices come
  from the `model_price_stats` materialized view and the index from `collector_index_segments`,
  both refreshed hourly by pg_cron, so new ingests take up to an hour to show.
- **Env:** local dev needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see
  `.env.example`); without them queries fail quietly. Ingest needs `SUPABASE_SECRET_KEY` in
  `.env.local`. It bypasses RLS and must never reach client code or a `VITE_` variable.

## Rules

**Data and correctness**

- All Supabase reads go through TanStack Query and the shared client
  (`src/integrations/supabase/client.ts`); query hooks live in `src/lib/*Queries.ts` and
  take their keys from `src/lib/queryKeys.ts`. The client is typed from
  `src/integrations/supabase/types.ts`; regenerate it after a migration the app reads.
- RLS: a table with RLS on and no read policy returns zero rows silently on the anon key.
  Check policies before wiring the frontend to a table. A new table or view follows the
  checklist in `docs/PROJECT.md` → Security (RLS, revoked writes, `security_invoker`).
- The CSP in `vercel.json` blocks any external host it does not list. A new script, API,
  image or font host must be added there, and BaT's image CDN must not be hotlinked.
- Every percentage change is derived from a series via `src/lib/marketMetrics.ts`
  (`changeOver`, `changeBetween`). Never hand-write a change value; panels take a
  `RangeKey` prop rather than choosing their own window ([ADR 0007](docs/adr/0007-derive-every-change-from-the-series.md)).
- Never invent data. No fabricated prices, counts or quotes, and no third party's index
  name, rating, byline or logo without an agreement behind it.
- Index method parameters exist twice (migration and `src/lib/collectorIndex.ts`); change
  both. Other paired definitions are listed in `docs/PROJECT.md` → Operational gotchas.

**UI**

- The palette is monotone: every grey is a pure neutral. `text-up` and `text-down` are the
  only colour and mean only appreciation and depreciation; use `text-highlight` for
  emphasis ([ADR 0008](docs/adr/0008-monotone-palette.md)). No emoji in the UI.
- Multi-series charts get identity from `src/lib/seriesPalette.ts` (luminance and dash).
- Use the tokens in `src/index.css` (`bg-surface`, `text-highlight`, `border-border`) and the
  `.section-label` / `.hero-number` utilities.
- `src/components/ui/*` is generated by the shadcn CLI. Compose or wrap; don't hand-edit.
  Add a component with `npx shadcn@latest add <name>`.

**Code (enforced by lint)**

- No comments and no inline lint disables. A guarantee worth keeping goes in a test,
  `SECURITY.md`, `docs/PROJECT.md` or an ADR.
- `useEffect` only inside named hooks in `src/hooks`; timers only through a `timers.ts`
  helper; no `!` non-null assertions or double casts.
- App and landing code never import from `scripts/`, `api/`, `supabase/` or Node built-ins.

**Verification**

- Run `npm run typecheck`, `npm run lint` and `npm test` after a series of edits and show
  the output. TypeScript runs with `strict` and the unused-code checks everywhere; fix
  the type rather than casting around it.
- After changing a page or route, run `npx playwright test`.

## Records

- **User-visible change:** add a line to `CHANGELOG.md` under today's date (create the
  heading if needed), in the Added / Changed / Removed / Fixed groups.
- **Decision a future reader could reasonably undo** (a method, a data rule, a cost
  trade-off, a rejected alternative you measured): write an ADR in `docs/adr/` from the
  template and list the code or migration it governs on its "Governed code" line.
- **Infrastructure change:** update `docs/PROJECT.md`.

## Git

- Never commit or push to `main`: it deploys the app and the landing site. Work on a branch
  and open a PR.
- Merge your own PR once it does what was asked and CI is green; merging is the deploy and
  that is intended. Ask first before anything that was not asked for: spending money,
  destructive database work, or a change in direction.

## PR and commit conventions

Every agent follows these. They combine [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/)
for the subject, Git's own guidance for the body ("describe the problem, then why the
change solves it, in imperative mood"), and Google's engineering practices for PR descriptions.

**Commits**

```
<type>(<optional scope>): <imperative summary, lower case, no full stop>

<why: the problem and why this approach, wrapped at 72 columns. Omit for
trivial changes. The diff already says what changed.>

<trailers, e.g. Co-Authored-By>
```

- Types: `feat` (user-visible capability), `fix` (user-visible bug), `perf`, `refactor`
  (no behaviour change), `test`, `docs`, `build` (dependencies, Vite, tsconfig), `ci`,
  `chore` (anything else that ships nothing).
- Scopes, when they help: `app`, `landing`, `ingest`, `db`, `index`, `charts`, `auth`.
- Subject under 60 characters, imperative ("add", not "added" or "adds"); it completes
  "If applied, this commit will …".
- One logical change per commit. Typecheck, lint and tests pass at every commit.
- Mark a breaking change to a schema, URL or stored data with `!` after the type and a
  `BREAKING CHANGE:` trailer saying what callers must do.

**Pull requests**

- Title in the same `type(scope): summary` form.
- Description of a few lines under three headings, nothing else
  (`.github/pull_request_template.md`):
  - **What**: the change, in one to three bullets.
  - **Why**: the problem it solves; link the issue, ADR or report that prompted it.
  - **Verified**: the commands run and what was checked by hand (screens, queries,
    numbers before and after).
- No filler: no restating the diff file by file, no "this PR aims to", no summary of the
  summary. Screenshots for visual changes.
