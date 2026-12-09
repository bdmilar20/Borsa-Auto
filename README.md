# Borsa Auto

Market data for collector cars: what they actually sell for, by model, over time.

- App: https://borsa-auto.vercel.app
- Landing page: https://www.borsaauto.com

## How it works

```
bringatrailer.com ──► scripts/ingest ──► Supabase Postgres ──► React app (Vercel)
   results feed        Node, no deps       auctions table        React Query
```

Sale data comes from Bring a Trailer's completed auctions, about 278,000 since 2014.
BaT has no public API, so `scripts/ingest` reads the JSON feed behind its results pages.
Any single query on that feed stops at 10,000 results, so the backfill walks BaT's ~2,350
model pages one at a time. A daily GitHub Action picks up newly ended auctions.

Each row records the hammer price or, when the reserve wasn't met, the high bid
(`outcome = 'bid_to'`). Market charts use sold prices only.

## Running locally

Requires Node 26 (the ingest scripts run as TypeScript without a build step).

```bash
npm install
cp .env.example .env    # add the Supabase URL and publishable key
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm run dev:landing` | App / landing page dev servers |
| `npm run typecheck` | `tsc -b` across all project references |
| `npm test` | Vitest unit tests |
| `npx playwright test` | Browser smoke tests; Supabase is stubbed, no `.env` needed |
| `node --env-file=.env --env-file=.env.local scripts/ingest/daily.ts` | Ingest auctions from the last 3 days |
| `node --env-file=.env --env-file=.env.local scripts/ingest/backfill.ts` | Full history; resumable, takes hours |

Ingest writes with a Supabase secret key (`SUPABASE_SECRET_KEY` in `.env.local`, gitignored).
The browser only ever gets the publishable key, and reads go through row-level security.

## Layout

```
src/            app (pages, components, lib)
landing/        landing page entry, built separately
api/            Vercel functions (waitlist notifications)
scripts/ingest/ BaT ingest: backfill, daily, loader
supabase/       SQL migrations
docs/PROJECT.md schema, pipeline details, infrastructure IDs
```

## Notes

- The data source is undocumented and could change; the ingest fails loudly rather than
  writing partial rows, and the parsers are covered by tests in `scripts/ingest/bat.test.ts`.
- Prices are in each auction's currency. `sold_price_usd` is filled only for USD sales;
  no exchange rates are guessed.
