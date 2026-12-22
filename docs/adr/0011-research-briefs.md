# 0011. Build research briefs from daily materialized aggregates and gate what they quote

- Status: Accepted
- Date: 2026-12-10
- Governed code: `src/lib/researchBrief.ts`, `src/lib/researchNarrative.ts`, `src/lib/researchQueries.ts`

## Context

`/research` publishes a brief per make (46 makes with 100+ sales in the trailing twelve
months), per index segment, and per month for the whole market. Each brief needs a year of
volume, sell-through, median price, top sales, a price distribution, an index and movers,
for both the trailing twelve months and the twelve before. Computing that per page view
from `auctions` (about 200k rows) is too slow for PostgREST, and the free-tier database
(about 400 MB) ran out of temp space twice while the views were first built.

Two measurements shaped what a brief may say:

- **Thin make indexes drift.** The chained index used for segments, applied to a single
  make, falls when few models trade each month. Year to November 2026: Porsche −0.3%
  chained against +6.6% like-for-like; Ford −2.0% against +4.6%; Volkswagen −30.2%
  against −1.2%, while its median price was flat ($14,250 against $14,267).
- **Short-window movers are noise.** A three-month window put a Toyota 4Runner at +108%
  in the market brief; a twelve-month window on 7–9 sales per end put a W124 300E at
  +175%.

## Decision

- Briefs read six materialized views (`research_results` base, `research_scope_members`,
  `research_make_index`, `research_stats`, `research_top_sales`, `research_price_bands`),
  refreshed daily at 04:40 UTC by `refresh_research()`. The base keeps only id, slug,
  make, outcome, price and month, so it is half the size of a full copy; it is not
  exposed to anon. The rest are granted select to anon and authenticated.
- Market months run from January 2021 through the latest complete month. The router
  requires a slug, so use `latest` explicitly. The component also defaults an absent
  slug to the latest month. Makes use `research_make_index`. Market and segment briefs
  share the dashboard index family. Cut histories and volume bars at the brief month.
- A brief needs at least thirteen points to quote an index, with the last twelve published
  with 15 or more constituents (`isIndexReliable` in `src/lib/researchBrief.ts`).
  For thin series the tile says "Not quoted" (a dash for no points) and the chart
  shows the monthly median labelled as not mix-adjusted, with sold volume as for the
  index. Only make and segment narratives with a trend explain a thin basket.
  Hold the summary while stats, index, top sales or scoped movers are loading.
- Movers use a twelve-month window, ten or more sales at each end, and 24 or more sales
  a year (`BRIEF_MIN_ENDPOINT_SALES`, `BRIEF_MIN_ANNUAL_SALES`), on top of the
  dashboard's `isMoverEligible`.
- Year-on-year comparisons of volume, sell-through and median appear only when both
  periods have 30 or more sales.
- The narrative is a deterministic template over these figures (`researchNarrative.ts`),
  at most four sentences, with no model-generated text.
- Brief routes are public, like `/methodology`, so a link can be shared.

## Consequences

- A brief can be up to a day behind the hourly dashboard. The as-of month is printed.
- Most single-make indexes are not quoted today; that is the honest outcome until the
  chain is fixed or more data lands.
- Two definitions are paired: segment membership in `research_scope_members` repeats
  `index_segment_members`, and the make index repeats the segment index method. Change
  them together.

## Alternatives considered

- Querying `auctions` per page view: too slow and too much temp space on the free tier.
- Hourly refresh: costs disk churn for figures that change slowly; daily is enough.
- Quoting every make index: VW at 32 would have been the first number on its brief.
- An LLM-written narrative: cannot be checked line by line against the data.
