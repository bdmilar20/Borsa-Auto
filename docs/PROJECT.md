# Borsa Auto — Project Reference

Deep reference for infrastructure, data, and history. `CLAUDE.md` holds the always-loaded
rules; this file is read on demand when working on the pipeline, database, or deployment.
Update it when infra changes.

## Overview

Borsa Auto is a Bloomberg-style market intelligence platform for collector and classic cars.
It treats collector cars as financial assets — stock-style price tracking, auction data, and
analytics. Think Robinhood meets Hagerty Price Guide.

- **Live URL:** https://borsa-auto.vercel.app
- **GitHub:** https://github.com/bdmilar20/Borsa-Auto (private)
- **Owner:** Braeden Milar (bdmilar05@gmail.com)

## UI design principles

- **Inspiration:** Flighty (stark black/white hierarchy) + Robinhood (bold numbers, single
  accent color, minimal decoration)
- Dark theme throughout; bold price numbers are the hero element on every screen
- Single accent color — no decoration for decoration's sake
- Data density over empty space

## Tech stack

- **Frontend:** React 18 + TypeScript, Vite, Tailwind CSS, shadcn/ui + Radix, Recharts,
  React Router v6, TanStack React Query (use for ALL Supabase queries)
- **Backend/infra:** Supabase (DB + auth + RLS), Vercel (hosting, auto-deploy on push to
  `main`), Apify (BaT scraper on schedule), Make.com (Apify webhook → Supabase upsert)
- **Testing:** Vitest (`npm test`); Playwright is installed with a config + fixture

## Environment variables

Set in Vercel and in a local `.env` (not checked in — create it by hand):

```
VITE_SUPABASE_URL=https://djriaznvhxxpmguupaui.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key from Supabase dashboard>
```

Shared client: `src/integrations/supabase/client.ts`.

## Supabase

- **Project ID:** `djriaznvhxxpmguupaui` · **Region:** us-east-2
- **URL:** `https://djriaznvhxxpmguupaui.supabase.co`

### Schema

#### `auctions` (primary data table — live data from BaT)

| Column | Type | Notes |
|---|---|---|
| id | bigint | auto-increment (`auctions_id_seq`) |
| car_model_id | bigint | FK → car_models.id (nullable) |
| make / model / year | text / text / bigint | parsed from URL slug (see quirks) |
| sold_price / sold_price_usd | bigint | final sale price / USD equivalent |
| mileage | bigint | nullable |
| url | text | **UNIQUE — used as upsert key** |
| photo_url | text | hero image |
| sold_date | date | auction end date |
| has_reserve | boolean | inverted from BaT's `noReserve` |
| reserve_met | boolean | |
| bid_count | bigint | |
| location | text | countryCode from BaT |
| condition_notes | text | nullable |
| matching_numbers, original_engine, repainted, modified, high_mileage, full_history_docs | boolean | nullable condition flags |
| source | text | hardcoded `"bringatrailer"` |
| currency | text | default `"USD"` |
| raw_payload | jsonb | full BaT response |
| created_at | timestamptz | default now() |

#### Empty/planned tables

- `car_models` — editorial makes/models reference; planned generation/chassis classification
- `price_history` — time-series per model; planned market index charts
- `market_indexes` — aggregate index data (e.g. Hagerty)
- `similar_cars` — similarity relationships
- `value_impact_factors` — condition/spec price factors

### RLS

- `auctions`: public SELECT enabled (anon key can read)
- All other tables: RLS enabled, **no read policies** → anon key silently returns zero rows

## Data pipeline

```
Apify (BaT scraper) → webhook on run complete → Make.com → Supabase upsert
```

- **Apify actor:** `parseforge/bringatrailer-auctions-scraper` — start URL
  `https://bringatrailer.com/auctions/results/`, max 25 items/run, 512MB, webhook fires to
  Make on "Run succeeded"
- **Make.com:** scenario `5342118` "BaT → Supabase Pipeline", team `2146135`, runs every
  15 minutes; flow: Custom Webhook → Apify Get Dataset Items → Supabase Upsert a Record;
  webhook URL `https://hook.us2.make.com/ox8fvg3nn87p6eerxcs1mx03p0jsvkia`; Supabase
  connection `9327921`, Apify connection `9327766`

### Failure modes & defenses (learned the hard way, July 2026)

- **Make's "Upsert a record" module is actually a plain INSERT.** Re-scraped listings hit the
  `url` unique constraint and fail. Defense: an **Ignore error handler** on the Supabase
  module silently skips duplicates so one dupe can't fail the run or block the rest of the
  batch. Don't remove it.
- **`maxErrors: 3` auto-deactivates the scenario** after 3 consecutive failed runs — this is
  how the pipeline went deaf July 13–19 (duplicate-key errors × 3). Apify keeps running and
  webhooks queue up; queued payloads can be drained by manually re-running the scenario after
  reactivation (recovers data without spending Apify credits).
- **The actor's parser degrades as BaT changes markup**: `model` disappeared ~July 9; by
  July 13 `year` came through as `0` and `make` was gone. Defense: a before-insert trigger
  (migration `derive_year_model_from_bat_url`) derives year/make/model from the URL slug
  (`/listing/{year}-{make}-{model}-{instance}/`) via `parse_year_from_bat_url`,
  `parse_model_from_bat_url`, and the make parser, whenever the scraper omits them.
  **Open risk:** if the actor loses fields the URL can't recover (prices, dates), the trigger
  can't help — the health check surfaces this as rising null rates. Candidate fix: switch BaT
  actors (validate before switching).
- **Non-vehicle listings** (luggage, memorabilia) get tagged `source =
  'bringatrailer-non-vehicle'` by the trigger's guard (catches `year: 0` as well as NULL).
  The frontend filters on this (`.neq("source", "bringatrailer-non-vehicle")`).
- **Supabase free tier auto-pauses** after ~7 days without activity, causing connection
  errors; it wakes on its own. A paused project is a symptom of upstream silence, not the
  root problem.

### Monitoring

- Weekly Claude Code scheduled task `borsa-auto-data-pipeline-review` (Wednesdays 9:07am):
  read-only health check of scenario status, row counts, and null rates.
- Manual spot-check: is the Make scenario `isActive`, and is `max(created_at)` in `auctions`
  recent relative to the 15-minute schedule?

### Known data quirks

- `has_reserve` requires inverted logic: `if(noReserve, false, true)`
- Null make/model on a non-vehicle listing is correct behavior, not a bug
- "Mercedes Benz Sl550" model parsing splits incorrectly from URL — known issue, fix later

## Vercel

- **Project ID:** `prj_CPcP4IfsTsRd9POKCeJ2dBANeCe5`
- **Team:** `team_5LJRCZY7Dahr0J1ATZo8L0OV` (`bdmilar20s-projects`)
- Auto-deploys on push to `main`

## Available MCP connectors

Claude Code sessions have direct tool access to: Supabase (SQL, migrations, edge functions),
Vercel (deployments, build/runtime logs), Make (scenario blueprints, webhooks), Apify (run
actors, fetch datasets), plus GitHub via `gh`, Google Drive/Gmail/Calendar, Spotify.

## Roadmap notes

- **Monetization (planned):** modular subscription — pay per feature, not flat tiers. Target
  communities: r/classiccars, r/porsches, r/JDM, enthusiast forums.
- **Planned data sources:** Hagerty Price Guide (primary index reference), Cars and Bids
  (JS-rendered SPA — needs paid Apify actor), RM Sotheby's, Gooding & Company, Mecum, Bonhams.

## Key decisions & history

- Cars & Bids abandoned as first scraping source — JS-rendered SPA, no free scraper
- BaT chosen: WordPress/server-rendered, 230k+ completed auctions, audience overlap
- Make HTTP module can't scrape JS-rendered sites — that's why Apify is used
- Lovable.dev did initial scaffolding — all development now in Claude Code
- Schema-before-scraping discipline: audit and fix schema before running the scraper
- RLS enabled with no policies = silent zero-row returns — always check before frontend wiring
