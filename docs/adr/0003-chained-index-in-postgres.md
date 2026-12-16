# 0003. Compute the index family in Postgres as a chained, sales-weighted geometric mean

- Status: Accepted
- Date: 2026-12-08 (segments added 2026-12-09)
- Governed code: `src/lib/collectorIndex.ts`, `src/lib/indexSegments.ts`, `src/lib/indexLevels.ts`

## Context

The headline number is the Borsa Collector Car Index. The basket of models that trade in
any month changes constantly: models enter the data, go quiet, return. A fixed-basket
index rebased at the start of a window (the first client-side implementation) cannot
survive a model entering or leaving mid-window, so it required a full five-year history and
covered a fraction of the market. Two implementations, one in SQL and one in the browser,
also drifted apart.

## Decision

One method, computed in Postgres (`supabase/migrations/20261209030157_collector_car_index.sql`,
generalised in `20261209150000_index_segments.sql`), published at `/methodology`:

1. Model price per month is the rolling three-month median of [ADR 0002](0002-rolling-median-model-price.md).
2. A model contributes to month *t* when its windows ending at *t* and *t−1* each hold at
   least **5** sales. Its relative is median(*t*) / median(*t−1*). Relatives outside
   **0.5–2** are dropped as data errors or extreme mix shifts.
3. Each contributing model is weighted by its sold count in the **12 months before *t***,
   so weights are fixed before the month being measured.
4. The month's link is the **weighted geometric mean** of the relatives. The level chains
   from **100 = January 2020**.
5. Under the constituent floor (**10** for the headline, **6** for segments) the level
   carries forward and the month is marked unpublished. The current month is provisional.

Segments (German, Italian, British, Japanese, American; Blue Chip, Core, Attainable by a
model's all-time median, so models do not migrate between tiers as they appreciate) use the
same computation over the same sales base. The headline is the `Market` segment, so a
method change cannot reach one and miss the other. Parameters are mirrored in
`src/lib/collectorIndex.ts` for the methodology page; change both together.

## Consequences

- The basket re-forms every month from whatever clears the thresholds, so the index does
  not depend on how many rows happen to be loaded.
- Mix changes within a model (a run of RS cars in a base-model window) still move the
  index. The variant split ([ADR 0005](0005-split-bat-model-pages-into-variants.md)) and
  stock filter ([ADR 0004](0004-price-stock-vehicle-lots-only.md)) reduce this.

## Alternatives considered

- Client-side fixed-basket indexes: see Context.
- Repeat-sales (Case-Shiller style): BaT carries no VIN in its feed, so resales of the same
  car cannot be matched reliably.
- A $250k+ or $1M+ "top of market" segment: measured and rejected. 22 models and 123 sales
  clear $1M in twelve years; even a $250k floor publishes 19 of 83 months.
