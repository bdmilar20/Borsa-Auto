# Architecture decision records

Short records of decisions that are not obvious from the code: what was decided, why, and
what was rejected. Format follows [MADR](https://adr.github.io/madr/) (minimal variant).

Add one when a change rests on a judgment a future reader could reasonably undo: a method
choice, a data rule, a cost trade-off. Copy `template.md`, take the next number, and link
it from the code or migration it governs. An accepted record is not edited to reverse it;
write a new one that supersedes it.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-ingest-bat-results-feed.md) | Ingest Bring a Trailer through its results feed, walking model pages | Accepted |
| [0002](0002-rolling-median-model-price.md) | Price a model by its rolling three-month median; carry gaps forward | Accepted |
| [0003](0003-chained-index-in-postgres.md) | Compute the index family in Postgres as a chained, sales-weighted geometric mean | Accepted |
| [0004](0004-price-stock-vehicle-lots-only.md) | Price only stock vehicle lots | Accepted |
| [0005](0005-split-bat-model-pages-into-variants.md) | Split BaT model pages into models and variants | Accepted |
| [0006](0006-hedonic-price-model.md) | Explain price differences with a hedonic model fitted in Postgres | Accepted |
| [0007](0007-derive-every-change-from-the-series.md) | Derive every percentage change from the plotted series | Accepted |
| [0008](0008-monotone-palette.md) | Monotone palette; green and red mean only up and down | Accepted |
| [0009](0009-hourly-live-auction-sync.md) | Sync live auctions hourly from BaT's auctions page | Accepted |
| [0010](0010-licensed-model-photos.md) | Show licensed Wikimedia photos per model, never auction listing photos | Accepted |
| [0011](0011-research-briefs.md) | Build research briefs from daily materialized aggregates and gate what they quote | Accepted |
| [0012](0012-ingest-watchdog-in-pg-cron.md) | Watch the ingest jobs from pg_cron, not from GitHub | Accepted |
| [0013](0013-validate-and-retry-ingest-without-dependencies.md) | Validate BaT payloads and retry transient failures, without dependencies | Accepted |
| [0014](0014-data-contracts-on-the-public-api.md) | Check data contracts on the public API with a dependency-free script | Accepted |
| [0015](0015-schedule-ingest-in-pg-cron.md) | Schedule the ingest jobs from pg_cron through an Edge Function | Accepted |
