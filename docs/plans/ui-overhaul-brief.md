# Brief: overnight UI overhaul (start after usage resets)

Paste into a NEW Claude Code session in this repo: "Execute docs/plans/ui-overhaul-brief.md."

Braeden is asleep and fully hands-off: do not stop to ask; make the call a senior product
designer/engineer would make and note it. He shows this app to senior engineers on Fri 2026-12-11.

First read AGENTS.md, CLAUDE.md, docs/PROJECT.md and the top of MEMORY.md and follow every rule
(monotone palette, green/red only for up/down, never hand-write % changes, series identity via
src/lib/seriesPalette.ts, don't hand-edit src/components/ui, MEMORY.md entry, typecheck + lint +
`npx playwright test` green, never push to main).

Standing rule: "If ever you are pondering, default to research." Research before any plan or code.

## What's wrong (all must be fixed)
- Charts: a blue focus box appears around the chart area on click; almost no date labels; no
  click-and-drag. Must behave like a stock chart: crosshair with date + value readout, real time
  axis, range buttons (1M/3M/6M/YTD/1Y/5Y/All), drag to zoom/pan, smooth hover. Same for market
  index charts (floating line, blue focus boxes, clickable dots).
- Dashboard: tiny watchlist rail, plain car list, small narrow heat map at the bottom. Needs a real
  terminal/fintech layout that uses wide screens.
- Landing: looks like two UIs glued together; make it one coherent top-tier design with a rich
  footer like leading AI-startup sites.
- Methodology: not its own nav tab, and currently a plain markdown page. Fold into the product
  ("How the index works" from footer + info affordance by the index), properly designed.
- Logo grainy at small sizes (src/components/brand/BrandLogo.tsx, public/brand/*.svg): crisp
  small-size optical variant.
- Garage and placeholders feel fake. Goal: from mock app to fully fledged app; a cool app lets
  people customize (saved watchlists, pinned indexes, default range, density, reorderable panels),
  persisted per user in Supabase with RLS, read via TanStack Query.

- Onboarding: after first sign-in, a short intro questionnaire built to current best practice
  (research it: few questions, one per screen, progress indicator, skippable, "prefer not to say"
  options). Examples: which makes/models/eras interest you, do you own collector cars (which), what
  you use Borsa for (buying, selling, tracking value, curiosity), budget range. Answers personalize
  the dashboard (default watchlist, featured indexes, movers filtered to interests) and are editable
  in Settings. Store in Supabase with RLS.
- Relevance: the default car lists surface obscure makes (e.g. International Harvester ~10th) with
  no context. Rank defaults by sales volume/liquidity and the user's interests, keep low-volume
  outliers out of movers, and give every car row enough context (image or make mark, era, segment)
  that a newcomer knows what it is.
- AI features (natural-language search, car explainers): out of scope tonight; leave room in the
  layout and note ideas in the spec.

## Phase 1: research (cite sources in the spec)
1. Anthropic's frontend-design skill (github.com/anthropics/claude-code, plugins/frontend-design
   SKILL.md) and https://claude.com/blog/improving-frontend-design-through-skills. Also local skills
   frontend-ui-engineering, dataviz, design:design-critique.
2. Charts/layout patterns from TradingView, Koyfin, Robinhood, Public, Bloomberg web; app-shell
   polish from Linear and Vercel.
3. Landing pages + footers of leading AI startups (Linear, Vercel, Anthropic, Perplexity, Cursor, Ramp).
4. Charting: Recharts (installed) vs TradingView lightweight-charts (Apache-2.0). Only add a new
   dependency if docs/plans/approved-deps.txt lists it.
5. Customization and onboarding-questionnaire best practices, and the data model.

## Phase 2: spec
docs/plans/ui-overhaul.md: direction, text wireframes, components, chart spec, data model, sources,
ordered tasks.

## Phase 3: build
- Branch `feat/ui-overhaul` from main; commit per vertical slice.
- Parallelize independent slices with subagents in isolated worktrees; no two edit the same files.
- Order: (1) shared stock-style chart used everywhere, no focus artifact; (2) dashboard redesign;
  (3) logo; (4) landing + footer + methodology fold-in; (5) onboarding questionnaire + customization + real Garage;
  (6) polish car and brand pages.
- Verify in the browser preview at 1440/1920/2560 and 375 wide; screenshot; finish with a
  self design-critique pass and fix the top issues.

## Finish
Push, open a PR to main (what/why/how verified). Do NOT merge; Braeden reviews the Vercel preview in
the morning. Final message: two short paragraphs with PR link, preview URL, done, left.
