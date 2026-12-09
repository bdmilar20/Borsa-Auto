# UI overhaul — spec and progress log

Brief: `docs/plans/ui-overhaul-brief.md`. Loop: `docs/plans/ui-overhaul-loop.md`.
Branch `feat/ui-overhaul` (worktree `.claude/worktrees/ui-overhaul-a0b3da`). PR to `main`, never merged by an agent.

## Progress log (newest first — resume from here after any pause)

### Iteration 2 — 2026-12-09 (after usage reset)
- Wave 1 agents hit the 5-hour limit mid-slice; resumed (work was uncommitted in their worktrees
  `agent-ad4bcc36…` charts, `agent-a3b7927c…` data, `agent-a1fc21e1…` brand).
- New requirement (loop doc updated): study 20–30+ fintech/AI-native sites and add a reference
  table; every major screen must trace to named references. Research agent running → notes
  `fintech-references.md`; fold into the "References" section below when it lands.

### Iteration 1 — 2026-12-09
- Done: research digest (sources below), this spec, baseline screenshots at 1440.
- Dev-only auth bypass added for visual review: `VITE_DEV_AUTH_BYPASS=1` in the gitignored
  `.env.local` lets `RequireAuth` render app routes signed out. Guarded by `import.meta.env.DEV`,
  so it is compiled out of production builds. Launch config `dev-ui` (port 8095, auto-moves).
- Baseline defects seen (ranked): (1) movers/screener led by thin outliers — Ford GT +2898%,
  Yugo GV +3746% on 2 sales; (2) headline chart has two date labels total, no axis, no crosshair
  readout beyond the header; (3) dashboard is one long column with a 300px rail; heat map last;
  (4) Methodology is a top-nav tab; (5) mock news/ending-soon in the rail reads fake.
- Wave 1 dispatched (Sonnet, isolated worktrees, disjoint files): A charts, B relevance + prefs
  data layer, C brand (logo, landing, footer, methodology).
- Next: review wave 1 diffs + screenshots, merge; wave 2 = dashboard redesign (uses A + B),
  onboarding + Settings prefs + real Garage; wave 3 = car/brand page polish, critique pass.

## Direction

A terminal for collector cars: true-black surfaces, neutral greys, one type system with hard
contrast (mono for labels and tickers, sans for prose, heavy tabular numerals for prices).
Colour appears only as green/red price movement. Density is a feature on wide screens; nothing
decorative that doesn't carry data. Every number traces to a chart beside it.

Rules restated from `AGENTS.md`: monotone palette; green/red only for up/down; changes only via
`marketMetrics` (`changeOver`/`windowOf`); multi-series identity via `seriesPalette`; don't edit
`src/components/ui/*`; no emoji; no new dependencies (none in `approved-deps.txt`).

## Chart spec — `src/components/charts/StockChart.tsx`

One Recharts component behind every time-series chart (headline index, segment indexes, car
page, brand page, compare tray, garage).

- **Data**: `{ t: string /* ISO month */, v: number }[]` for one series, or several keyed series
  for multi-line mode (identity from `seriesPalette`, rebased with `toPercentChange`).
- **Time axis**: numeric x (epoch ms), ticks chosen from the visible span — months under ~8
  months, quarters under ~3 years, years beyond; labels `Mar ’24` / `2024`. Y axis on the right,
  4–5 ticks, compact USD or index level, light grid lines only on y.
- **Crosshair**: vertical + horizontal hairline at the hovered point, a date pill on the x axis
  and a value pill on the y axis, header readout (value, change from window start, date) like
  Robinhood/TradingView. No floating tooltip box in single-series mode.
- **Range buttons**: 1M 3M 6M YTD 1Y 5Y All (`RangeKey` extended; monthly data, so 1M = two
  points). Disabled when history is shorter than the window.
- **Drag**: press-drag across the plot draws a shaded `ReferenceArea` and the header shows the
  change between the two ends (measure); release zooms to that span; double-click or "Reset"
  returns to the range. Touch: drag scrubs the crosshair.
- **Line colour**: up if last ≥ first in the visible window, else down (Robinhood rule). Dashed
  baseline at the window's first value.
- **No focus artifact**: `accessibilityLayer` stays on for keyboard users, but mouse focus never
  draws an outline (`:focus:not(:focus-visible)` rule on `.recharts-wrapper`/`.recharts-surface`),
  no clickable dots, `activeDot` only on hover.
- Smooth hover: no animation, memoised data, `isAnimationActive={false}`.

## Dashboard (wave 2)

```
┌ TopNav: logo · Dashboard · Garage · Auctions ······ ⌘K search · range · account ┐
├──────────────────────────── 12-col grid, gap 16, max 2560 ─────────────────────┤
│ Headline index (8 col, tall StockChart)       │ Watchlist (4 col, rows w/ spark) │
│ Snapshot strip under chart                    │                                  │
├───────────────────────────────────────────────┴──────────────────────────────────┤
│ Movers (gainers | losers, liquid only)  │ Segment indexes (mini charts, click →) │
├──────────────────────────────────────────┴───────────────────────────────────────┤
│ Heat map (full width, tall)                                                       │
├──────────────────────────────────────────────────────────────────────────────────┤
│ Screener (full width, liquidity-ranked default)                                   │
└──────────────────────────────────────────────────────────────────────────────────┘
```
≥1920: index 6 / watchlist 3 / indexes 3. ≥2560: heat map beside screener. 375: one column.
Panels reorderable and hideable (Customize menu); order, pinned indexes, default range and
density persist per user. Mock "ending soon"/news leave the dashboard (they stay labelled on the
Auctions page). Room reserved in the header for natural-language search (AI, out of scope).

## Relevance

`liquidityScore = log(1 + sales_12m) * recency` ranks defaults. Movers require
`MIN_SALES_FOR_RANKING` (raise to 24) and cap absurd windows: a model whose window starts on a
single sale is excluded. Every car row shows a make mark (monogram tile), era (`1986–1991`) and
segment (sports, GT, SUV/4x4, truck, classic, modern exotic) from `src/lib/carContext.ts`.
Interests from onboarding boost matching makes/eras.

## Data model (Supabase, RLS)

`public.user_preferences` — `user_id uuid pk references auth.users on delete cascade`,
`interests_makes text[]`, `interests_eras text[]`, `owns_collector_car text`, `owned_cars text[]`,
`uses text[]`, `budget text`, `onboarded_at timestamptz`, `default_range text`,
`density text`, `layout jsonb` (panel order/hidden), `pinned_indexes text[]`, `updated_at`.
`public.user_watchlists` — `id uuid`, `user_id`, `name`, `model_slugs text[]`, `position int`.
`public.user_garage` — `id uuid`, `user_id`, `model_slug`, `year int`, `purchase_price`,
`purchase_date`, `notes`. Policies: `to authenticated using ((select auth.uid()) = user_id)
with check (same)`; index on `user_id`. Reads/writes via TanStack Query hooks in
`src/lib/preferences.ts`; if the table is missing or the user is signed out, hooks fall back to
localStorage so the UI never breaks. **The migration is written but not applied** — applying it
to production is Braeden's call (one SQL file, additive).

## Onboarding (wave 2)

After first sign-in when `onboarded_at` is null: four screens, one question each, progress bar,
Skip on every screen, "Prefer not to say" where personal. (1) Makes/eras you follow (chips,
multi). (2) Do you own collector cars — no / yes, which (model search). (3) What you use Borsa
for (buying, selling, tracking value, curiosity). (4) Budget band (prefer not to say). Final
screen shows the watchlist and indexes built from the answers. Editable in Settings → Preferences.

## Landing + methodology (wave 1, slice C)

One design system shared with the app: same type, same black, same chart. Sections: hero (live
index chart + headline number), what you get (three product shots), how the index works (short,
links to the full page), coverage numbers, closing CTA, rich footer (wordmark, Product,
Resources incl. "How the index works", Company, Legal, data-source credit, status line).
Methodology leaves the top nav; it becomes a designed long-form page (sticky table of contents,
formula blocks, live parameter table, chart) reached from the footer and an (i) affordance by the
index on the dashboard.

## AI ideas (out of scope tonight)

Natural-language screener ("air-cooled 911s under $100k rising this year"), per-model explainer
("why the E30 M3 moved"), comps summary on the car page. Header search box is sized to host it.

## Sources

- Anthropic, "Improving frontend design through skills" — https://claude.com/blog/improving-frontend-design-through-skills
- frontend-design skill listing — https://www.skills.sh/anthropics/claude-plugins-official/frontend-design
- Robinhood chart colour rule and baseline — https://robinhood.com/us/en/support/articles/using-charts/
- Period vs range selectors — https://www.syncfusion.com/react-components/react-charts/interactivity ; ChartIQ navigation — https://documentation.chartiq.com/tutorial-Navigation.html
- Recharts focus discussion — https://github.com/recharts/recharts/discussions/4484 ; ReferenceArea API — https://recharts.github.io/api/ReferenceArea
- lightweight-charts licence/attribution (not chosen: no approved dep, attribution requirement) — https://github.com/tradingview/lightweight-charts/blob/master/NOTICE
- Koyfin dashboards (movable/resizable widgets) — https://koyfin.com/help/mydashboards-myd ; compact density — https://www.koyfin.com/help/release-notes/v3-90-compact-table/
- Linear landing structure — https://linear.app ; Vercel — https://vercel.com
- Onboarding surveys (3–5 questions, always skippable, act on every answer) — https://www.appcues.com/blog/user-onboarding-surveys ; progress indicators — https://smashingmagazine.com/2023/04/design-effective-user-onboarding-flow
- Supabase RLS (`(select auth.uid())`, index user_id) — https://supabase.com/docs/guides/database/postgres/row-level-security ; per-user tables — https://supabase.com/docs/guides/auth/managing-user-data ; jsonb guidance — https://supabase.com/docs/guides/database/json
- Full digest: side-session notes `ui-research.md`.
