# 0006. Explain price differences with a hedonic model fitted in Postgres

- Status: Accepted
- Date: 2026-12-09
- Governed code: `src/lib/priceModel.ts`

## Context

The car page showed a "value impact" card with invented percentages for mileage, owners and
transmission. The real question it answered (how much does a manual or low mileage add for
this model?) has a standard answer: a hedonic regression, the method statistical agencies
and used-car guides use to price heterogeneous goods.

## Decision

`refresh_price_model()` (pg_cron, daily) fits, over `clean_sales`:

- **Stage 1:** log price on model × sale-year fixed effects (absorbed by demeaning within
  each cell, so a manual 993 is compared with automatic 993s sold the same year) plus
  manual, one-owner, long-owned, no-reserve, foreign-spec and model year.
- **Stage 2:** per model, residual log price on log miles, using sales that state an
  odometer reading. Each model's elasticity is shrunk toward the overall one (−0.19) by
  empirical Bayes, so a model with few readings borrows strength instead of quoting noise.

OLS runs in PL/pgSQL (`ols_solve`). The client (`src/lib/priceModel.ts`) shows an estimate
of median × exp(Σ weight × (this car − model's mix)); the mileage control appears only with
10+ readings, and positive elasticities read as zero.

## Consequences

- Weights are **associations in sold results, not causes**. "No reserve −27%" is mostly
  seller selection. The UI and `/methodology` say so.
- Condition, colour and title status are not in BaT's feed, so they are not modelled.
- No new infrastructure: the model lives beside the data and refreshes with it.

## Alternatives considered

- Keep illustrative numbers: indistinguishable from fabricated data.
- Fit offline in Python and upload coefficients: another runtime and job to maintain for a
  model this small.
