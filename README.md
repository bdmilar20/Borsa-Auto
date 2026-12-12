# Borsa Auto

[![CI](https://github.com/bdmilar20/Borsa-Auto/actions/workflows/ci.yml/badge.svg)](https://github.com/bdmilar20/Borsa-Auto/actions/workflows/ci.yml)
[![Data contracts](https://github.com/bdmilar20/Borsa-Auto/actions/workflows/data-contracts.yml/badge.svg)](https://github.com/bdmilar20/Borsa-Auto/actions/workflows/data-contracts.yml)

Market data for collector cars: what each model actually sells for, how that moves over
time, and a headline index for the market as a whole. Built on every completed Bring a
Trailer auction since 2014.

**App:** https://borsa-auto.vercel.app (sign-in required) ·
**Methodology:** https://borsa-auto.vercel.app/methodology (public) ·
**Data quality:** https://borsa-auto.vercel.app/data (public) ·
**Research:** https://borsa-auto.vercel.app/research (public) ·
**Landing:** https://www.borsaauto.com

![Borsa Auto dashboard: the headline index, watchlist, market movers and segment indexes](docs/images/dashboard.webp)

## What it does

- **Borsa Collector Car Index** and eight segment indexes (by country and price tier),
  monthly from January 2020 = 100.
- **Model pages** with a price history, every individual sale, volume, and a price model
  showing what manual, mileage, ownership and reserve are associated with for that model.
- **Screener, movers and heat map** across ~2,700 models, all reading one shared time range.
- **Live auctions** currently running on BaT, on an hourly sync.
- **Research briefs** per make, per segment and per month: volume, sell-through, median,
  top sales, price bands and movers against the twelve months before, with a short summary
  written from those figures. ([ADR 0011](docs/adr/0011-research-briefs.md))
- **Data quality page** tracing every result from ingest to index, with pipeline freshness.
- Watchlists, a garage of owned cars marked to market, and per-user preferences.

### Screens

Captured from the running app against production data
([`scripts/screenshots`](scripts/screenshots/capture.spec.ts)).

| Car page | Research brief | Data quality |
| --- | --- | --- |
| ![Car page for the Porsche 996 911 Carrera: price history with every sale, stats and a licensed photo](docs/images/car-page.webp) | ![Porsche market brief: summary, headline figures and the make index](docs/images/research-brief.webp) | ![Data quality page: results from ingest to index and pipeline freshness](docs/images/data-quality.webp) |

## Architecture

```mermaid
flowchart LR
  BaT["bringatrailer.com<br/>results feed + auctions page"]
  subgraph GHA["Edge Function, run by pg_cron"]
    daily["daily.ts<br/>daily"]
    live["live.ts<br/>hourly"]
  end
  subgraph SB["Supabase Postgres"]
    auctions[("auctions<br/>~256k rows")]
    liveTable[("live_auctions")]
    rules["variant rules +<br/>stock filter"]
    views[("model_price_stats<br/>collector_index_segments<br/>price model")]
    user[("user_* tables<br/>RLS per user")]
  end
  app["React app<br/>Vercel"]

  BaT --> daily --> auctions
  BaT --> live --> liveTable
  auctions --> rules --> views
  views -->|pg_cron, hourly| views
  views -->|anon key, React Query| app
  liveTable --> app
  app <-->|signed-in user| user
```

- **Ingest** (`scripts/ingest/`): BaT has no public API, so the scripts read the JSON feed
  behind its results pages. Any query on that feed stops at 10,000 results, so the backfill
  walks ~2,350 model pages one at a time; a daily Action picks up new results. Node standard
  library only, no build step. ([ADR 0001](docs/adr/0001-ingest-bat-results-feed.md))
- **Cleaning** (SQL): titles are resolved to a model or variant (BaT's pages lump the
  Aventador SVJ in with the base car), and only stock vehicle lots are priced: no parts,
  trailers, replicas, restomods or race cars.
  ([ADR 0004](docs/adr/0004-price-stock-vehicle-lots-only.md),
  [0005](docs/adr/0005-split-bat-model-pages-into-variants.md))
- **Aggregation** (SQL): materialized views compute every model's monthly price and the
  index family (hourly by pg_cron; the price model, research briefs and `/data` daily), so
  the browser reads small precomputed rows.
- **App** (`src/`): React 18, Vite, Tailwind, shadcn/ui, TanStack Query, Recharts. Reads
  with the publishable key through row-level security; the ingest's secret key never
  reaches the client.

## How the numbers are computed

- **Model price** = median USD hammer price of sold auctions over a rolling three months.
  Reserve-not-met bids are excluded. A month with no sales carries the last price forward
  and is marked; nothing is interpolated. ([ADR 0002](docs/adr/0002-rolling-median-model-price.md))
- **Index** = chained, sales-weighted geometric mean of month-on-month model price relatives,
  using models with 5+ sales in both windows, weighted by the prior 12 months' sales.
  ([ADR 0003](docs/adr/0003-chained-index-in-postgres.md), full write-up at
  [/methodology](https://borsa-auto.vercel.app/methodology))
- **Price model** = hedonic regression of log price on model × sale-year fixed effects plus
  attributes, fitted in PL/pgSQL. Its weights are associations, not causes.
  ([ADR 0006](docs/adr/0006-hedonic-price-model.md))
- **Exclusions** = reserve-not-met bids, non-USD sales, non-vehicle lots and cars that are not
  stock examples (replicas, projects, modified, race). Each is counted, with coverage by year
  and make and live pipeline freshness, at [/data](https://borsa-auto.vercel.app/data).
- Every percentage on screen is derived from the series drawn beside it.
  ([ADR 0007](docs/adr/0007-derive-every-change-from-the-series.md))

## Running locally

Requires Node 26 (the ingest scripts run as TypeScript without a build step). Everything
in the first block works on a fresh clone with no credentials:

```bash
npm ci
npm test                              # unit tests
npx playwright install chromium       # once: the browser the tests drive
npx playwright test                   # boots Vite and stubs every Supabase call
npm run build && npm run build:landing
```

The app reads market data from Supabase. `.env.example` holds the project URL and its
anon key, the same browser-safe values the deployed app ships; row-level security limits
them to public reads:

```bash
cp .env.example .env
npm run dev             # http://localhost:8080
```

Without them the dev server shows a setup page naming what is missing. Every route except
`/methodology`, `/data` and `/research` asks you to sign in; to look around without any
setup, use the [live app](https://borsa-auto.vercel.app).

| Command | |
| --- | --- |
| `npm run dev` / `npm run dev:landing` | App (:8080) / landing site (:8081) |
| `npm run typecheck` | `tsc -b` across all project references |
| `npm run lint` | ESLint, whole repo |
| `npm test` | Vitest unit tests (metrics, index, parsers, price model, query hooks, SQL ↔ TypeScript parity) |
| `npm run test:coverage` | Unit tests with a coverage report in `coverage/` |
| `npx playwright test` | Browser smoke and axe accessibility tests; boots Vite and stubs every Supabase call |
| `npm run check` | typecheck + lint + unit tests |
| `npm run check:data` | Data contracts on the published views and the `auctions` funnel, read through the public API ([ADR 0014](docs/adr/0014-data-contracts-on-the-public-api.md); measured [source profile](docs/PROJECT.md#source-profile-auctions-measured-2026-12-11)) |
| `node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/daily.ts` | Ingest the last 3 days of results |

Ingest writes with `SUPABASE_SECRET_KEY` in `.env.local` (gitignored). CI runs typecheck,
lint, unit tests, both builds and the smoke tests on every pull request.

## Repository layout

```
src/              app: pages, components, lib (pure logic, unit tested)
src/landing/      landing site, built separately (vite.config.landing.ts)
scripts/ingest/   BaT ingest; a Cars & Bids importer awaiting an approved export
supabase/         SQL migrations: views, index, price model, RLS
api/              Vercel function
tests/            Playwright smoke, keyboard and axe accessibility tests
docs/             PROJECT.md (schema, pipeline, infra), adr/ (decisions),
                  data-sources.md (sources beyond BaT)
```

## Project notes

Built by one developer, largely with coding agents (Claude Code, Codex). `AGENTS.md` holds
the instructions they work from; `CHANGELOG.md` records what changed and `docs/adr/` why.
Security model and how to report an issue: [`SECURITY.md`](SECURITY.md).

## License

Code is [MIT](LICENSE). Auction data shown in the app belongs to its sources, chiefly Bring
a Trailer, and is not covered by this license.
