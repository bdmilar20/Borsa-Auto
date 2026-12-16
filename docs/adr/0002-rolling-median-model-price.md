# 0002. Price a model by its rolling three-month median; carry gaps forward

- Status: Accepted
- Date: 2026-12-08
- Governed code: `src/lib/marketModel.ts`, `src/lib/indexLevels.ts`, `src/lib/salesStats.ts`

## Context

Collector-car models trade thinly. A typical model sells a few times a month on BaT, many
less, and individual cars differ widely in condition and specification. A single month's
median for most models rests on one or two sales and swings wildly. Charts and percentage
changes built on that would mostly show noise.

## Decision

- A model's monthly price is the **median USD hammer price of sold auctions in that month
  and the two before it**. Reserve-not-met high bids are excluded: they are not prices.
- A month with no sales in its window has no price. The client **carries the last price
  forward and marks the month as not observed** (`MarketModel.observed[]`). Nothing is
  interpolated, smoothed or modelled into a gap.
- Each point carries the number of sales behind it (`monthly_count`). The client refuses
  to quote a change whose endpoints rest on fewer than 5 sales.
- Series are monthly. The shortest chart range is 3M; a 1M window would hold two points.
- The aggregation runs in Postgres as the materialized view `model_price_stats`, refreshed
  hourly by pg_cron. Computed per request it exceeded the anon role's statement timeout.

## Consequences

- Prices lag turning points by about six weeks, the cost of a three-month window.
- A carried-forward stretch draws a flat line. That is visible and labelled, and it is
  more honest than an interpolated slope that implies trades that never happened.
- New ingests take up to an hour to appear.

## Alternatives considered

- Single-month medians: too noisy at this volume.
- Means: dominated by one exceptional car.
- Linear interpolation across gaps: invents prices.
