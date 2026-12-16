# 0004. Price only stock vehicle lots

- Status: Accepted
- Date: 2026-12-09
- Governed code: `src/lib/relevance.ts`

## Context

BaT files everything related to a model under that model's page, and the ingest records
each lot as a sale. On thin, expensive models the junk dominated: a $43,000 enclosed car
trailer under the Ford GT produced "+2686%"; eight of nine "Ferrari F40" sales were
manuals, wheels, a hood, a sign and children's ride-ons. Separately, modified cars
(restomods, engine swaps, "-Style" builds, replicas, race cars) are real cars but not the
car the model's price claims to describe. Removing them took the Italian index from 128.93
to 99.29, much of it 57 Ferrari "6-Speed Conversion" sales.

## Decision

Two title-based SQL predicates, applied once in the `clean_sales` view that every price,
index and the price model read from:

- `is_vehicle_lot(title, slug)`: false for items (titles ending in Manual, Sign, Wheels,
  Hood…), bare trailers, children's and coin-op rides, scale models, and replicas or
  look-alikes filed under another car's page. About 900 of 200,000 sales.
- `is_comparable_sale(title)`: false for replicas and tributes, projects and non-runners,
  modified cars (restomods, conversions, BaT's "351-Powered 1956 Ford F-100" engine-swap
  convention) and race cars. 21,242 of 200,445 sold results (10.6%).

The rules are deliberately narrow and each one is measured against real titles in the
migration header before it is added.

## Consequences

- The index, screener and car page price the same set of cars.
- Index levels moved when this shipped (Market 101.00 → 97.14). That was the correction,
  not a regression.
- Title conventions can drift; a new convention needs a new rule.

## Alternatives considered

- Price outlier trimming ("cheap for the model"): mostly removes real project cars.
- Dropping titles without a year: mostly real cars (hot rods, replicas under replica pages).
- Treating every "X-Style" title as modified: "RSR-Style 1977 Porsche 911S" is a real 911.
