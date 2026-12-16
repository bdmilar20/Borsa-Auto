# 0001. Ingest Bring a Trailer through its results feed, walking model pages

- Status: Accepted
- Date: 2026-12-08
- Governed code: `scripts/ingest/bat.ts`

## Context

The product needs every completed collector-car auction with a price, a date and a model.
Bring a Trailer (BaT) is the largest online venue: about 278,000 completed auctions since
2014, server-rendered, with a consistent title convention. It has no public API.

The first pipeline (Apify actor → Make.com webhook → Supabase) degraded silently: the actor
stopped emitting year/make/model, Make's "upsert" module was a plain insert, and nothing
was written after 2026-08-13. It cost money and could not backfill history.

BaT's results pages are backed by an undocumented JSON endpoint,
`POST /wp-json/bringatrailer/1.0/data/listings-filter`. Two properties shape everything:

- Every query stops at about 10,000 items (277 pages of 36). An unfiltered query reaches
  back only about two months.
- A query can be scoped to a model page through `base_filter.keyword_pages`, whose IDs
  must be read from the `base_filter` JSON embedded in that model's page. The alert-bell
  IDs on `/models/` are post IDs and silently return nothing for many models.

## Decision

- `scripts/ingest/backfill.ts` walks all ~2,350 BaT model pages and queries each one
  separately. Models over the 10k cap (the 911 has ~21k) are split into sub-model pages and
  reported at the end of a run. It is resumable from a checkpoint in `.cache/`.
- `scripts/ingest/daily.ts` reads the unfiltered feed back a few days (default 3), skips
  stored URLs and fetches each new listing page to find its model page, so naming matches
  the backfill. A GitHub Action runs it daily.
- The scripts use only the Node standard library and run as TypeScript under Node 26, so
  CI and Actions need no `npm install` to ingest.
- Parsers fail loudly rather than write partial rows; `bat.test.ts` covers them against
  recorded payloads.
- Rows record the hammer price, or the high bid when the reserve was not met
  (`outcome = 'bid_to'`). Prices stay in the auction's currency; `sold_price_usd` is set
  only for USD sales. No exchange rates are guessed.
- Writes use a Supabase secret key (`sb_secret_…`) from the environment, never a `VITE_`
  variable. The browser reads with the publishable key through row-level security.

## Consequences

- Free, and complete for BaT. The whole dataset depends on one undocumented endpoint that
  can change without notice; a failing parser stops the daily run rather than corrupting
  data.
- One venue is a biased sample of the market. Other sources are tracked separately
  (a Cars & Bids importer accepts an authorized export; see `docs/PROJECT.md`).

## Alternatives considered

- Paid scraping actors (Apify) and a no-code pipeline: already failed once, recurring cost.
- Old Cars Data API: the free tier returns only the 20 most recent auctions, so it cannot
  backfill.
- Cars & Bids first: a JavaScript-rendered app with signed requests, and its terms require
  authorization to reuse results.
