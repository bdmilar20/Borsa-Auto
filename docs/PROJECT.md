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
  `main`); data ingest is being rebuilt (see Data pipeline)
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
| photo_url | text | BaT listing thumbnail. **Stored, never rendered**: BaT's terms forbid in-line linking (ADR 0010) |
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

#### `model_photos` (curated, licensed photo per model)

One reviewed Wikimedia Commons photo per model slug, shown on the car page. See
`docs/adr/0010-licensed-model-photos.md`. RLS on; anon and authenticated may read.

| Column | Type | Notes |
|---|---|---|
| slug | text | PK; `model_price_stats.slug` / `auctions.model_slug` |
| image_url | text | Commons thumbnail at 960px; check constraint: `https://upload.wikimedia.org/wikipedia/commons/thumb/%` |
| file_page_url | text | Commons file page (author, licence, original) |
| author / licence / licence_url | text | Credit "Photo: Author / Licence"; licence_url null for public domain |
| depicts | text | What the photo shows, e.g. "2003 Porsche 911 Carrera 4S (996)"; also the alt text |
| year_from / year_to | int | Years of the car shown (nullable when unknown) |
| reviewed_at | date | Reviewed by eye against the model's generation and body style |

Add photos by migration after reviewing them; only CC BY, CC BY-SA, CC0 or public domain.

#### Empty/planned tables

- `car_models` — editorial makes/models reference; planned generation/chassis classification
- `price_history` — time-series per model; planned market index charts
- `market_indexes` — aggregate index data (e.g. Hagerty)
- `similar_cars` — similarity relationships
- `value_impact_factors` — condition/spec price factors

#### `model_price_stats` (materialized view)

One row per `bat_model_slug`: modal make/model, year range, `sales_total`, `sales_12m`,
`last_sale_date`, `first_month`, and `monthly_median` (60 nullable points ending this month;
each is the median `sold_price_usd` of sold auctions in that month and the two before).
Refreshed at :07 every hour by pg_cron job `refresh-model-price-stats` (concurrently, so reads
never block). Granted SELECT to anon. Defined in
`supabase/migrations/20261209024200_model_price_stats.sql`, which also adds the
`(bat_model_slug, sold_date desc)` index the car page's comps query needs. Recorded in the
database as migration version `20261209024200`.

Rebuilt by `20261209140000_model_price_stats_vehicle_lots.sql` (applied 2026-12-09): it counts
only lots where `public.is_vehicle_lot(title, slug)` is true. BaT files parts, manuals, signs,
children's rides, bare trailers, replicas and "300SL-Style" conversions under model pages, and
the ingest stores them as sales (a $43k trailer under the Ford GT made "+2686%"). The rule is
title-based and narrow (~900 of ~200k sales); broad price or year heuristics were measured and
rejected (see the migration header). It also adds `monthly_count` (sales behind each rolling
median), which the client uses to refuse movers whose endpoints rest on fewer than 5 sales.
`collector_car_index` still reads `auctions` without this filter.

#### `collector_car_index` (materialized view)

The headline Borsa Collector Car Index: one row per month from 2020-01 (= 100). Each month's
change is the weighted geometric mean of per-model price relatives (rolling 3-month median
this month / last month), using models with 5+ sold auctions in both windows, weighted by
sold count over the prior 12 months; relatives outside 0.5–2 dropped; under 10 models → level
carries forward and `published = false`. Current month has `provisional = true`. Columns:
`month_start, level, constituents, window_sales, max_weight_share, published, provisional`.
Refreshed at :12 hourly by pg_cron job `refresh-collector-car-index`; granted SELECT to anon.
Defined in `supabase/migrations/20261209030157_collector_car_index.sql`; parameters are
mirrored in `src/lib/collectorIndex.ts` (`INDEX_PARAMS`) for the `/methodology` page — change
both together. Reads `auctions` directly, not `model_price_stats`.

Not to be confused with `model_market_stats`, a plain view from the August taxonomy work that
aggregates by `auctions.model_id`. The BaT ingest never sets `model_id`, so it is empty.

### RLS

- `auctions`: public SELECT enabled (anon key can read)
- `model_price_stats`: materialized views have no RLS; exposure is the anon SELECT grant
- All other tables: RLS enabled, **no read policies** → anon key silently returns zero rows

### Auth

- Supabase Auth, email + password. The app (`borsa-auto.vercel.app`) owns the session; the
  landing site only links to `/login` and `/login?mode=signup` there (`src/landing/config.ts`,
  override with `VITE_APP_URL`).
- `RequireAuth` gates every app route except `/login`, `/update-password` and `/methodology`.
  It gates the UI only: market data stays readable with the anon key (public BaT results).
- Dashboard settings Auth depends on (Authentication → URL Configuration): Site URL
  `https://borsa-auto.vercel.app`; redirect allow-list `https://borsa-auto.vercel.app/**` and
  `http://localhost:8080/**`. The built-in mailer sends only a few emails an hour, so
  confirmation and reset emails need custom SMTP; Resend (below) already sends from
  `borsaauto.com`.

### Landing page interest notifications

- **Retired 2026-12-09:** the landing form is gone (replaced by sign-up). The table, trigger,
  cron job and `api/waitlist-notification.ts` below are still deployed and now idle; existing
  rows are kept.

- Live landing page: `https://www.borsaauto.com`; Vercel project `borsa-auto-landing-page`
  (`prj_x8b2Cveu8wwY9BNfjUkNQAdF8nEF`). Git pushes to main also deploy the separate dashboard.
- The form inserts into `public.waitlist`. An AFTER INSERT trigger writes a snapshot to
  `waitlist_private.notification_outbox`, in the same transaction. Existing rows are not backfilled.
- Supabase cron job `borsa-waitlist-notifications` runs once a minute. It checks the previous
  HTTP response and dispatches one pending notification to the landing page's Vercel function.
  Provider/network outages retry with exponential backoff up to 10 attempts. Retries stop
  before Resend's 24-hour idempotency window; failed rows are retained for inspection.
- Live since October 9, 2026: domain verified, production endpoint deployed, job active.
  A browser submission delivered successfully to the owner's Gmail, confirmed by the owner;
  the labeled test entry was removed afterward.
- `api/waitlist-notification.ts` sends all form answers to `bdmilar05@gmail.com` through Resend,
  from `Borsa Auto <notifications@borsaauto.com>`. Reply points to the submitter's email.
  This does not send a confirmation email to the submitter.
- Vercel Production variables: integration-managed `RESEND_API_KEY`, `RESEND_EMAIL_DOMAIN`,
  and secret `WAITLIST_WEBHOOK_SECRET`. The matching secret is in Supabase Vault as
  `waitlist_webhook_secret`. Never put these values in source, client variables, or logs.
  Requests carry an HMAC of timestamp + exact JSON body; signatures expire after five minutes.
- Resend free resource: `ir_A5ryjrGmxTd93H9o`, domain ID
  `361c4089-0edb-4ec4-ab0b-4d7eeefa7998`. DNS is still hosted by Hostinger: TXT
  `resend._domainkey` is Resend's public DKIM key; TXT `send` is
  `v=spf1 include:amazonses.com ~all`; MX `send` points to
  `feedback-smtp.us-east-1.amazonses.com`, priority 10. All three use TTL 300.

To inspect status as an admin (not the browser anon role):

```sql
select status, count(*) from waitlist_private.notification_outbox group by status;
select waitlist_id, status, attempts, provider_id, last_error
from waitlist_private.notification_outbox order by created_at desc limit 20;
select active from cron.job where jobname = 'borsa-waitlist-notifications';
```

`sent` means Resend accepted the email; use its provider ID in Resend to confirm `delivered`.
Before manually retrying a failed row, inspect Resend to avoid duplicate delivery after its
24-hour idempotency window. A missing Vault secret leaves entries pending. Pause dispatch with
`cron.alter_job(jobid, active := false)` scoped to this job; new form submissions still save.
The private queue deliberately has RLS with no public policies. pg_net is managed by Supabase;
its extension metadata says public, but its objects live in net, not the exposed public schema.
The migration files here extend an existing hosted database; they are not a complete baseline.

## Data pipeline

**None running as of 2026-12-08.** The Apify → Make.com → Supabase pipeline was retired: the
Apify actor (`parseforge/bringatrailer-auctions-scraper`) had degraded and the pipeline had
written nothing since 2026-08-13. Make scenario `5342118` and webhook `2479090` are deleted.
Apify schedules/tasks must be removed in the Apify console (the MCP can't delete them).

Replacement under evaluation: BaT's own results endpoint,
`POST https://bringatrailer.com/wp-json/bringatrailer/1.0/data/listings-filter`
(undocumented; tested 2026-12-08).

- Body: `{"page":n,"per_page":36,"get_items":1,"get_stats":0,"sort":"td","base_filter":{...},"filter":{"keyword_pages":[]}}`.
  `base_filter.keyword_pages` is a list of BaT page IDs, copied from the `base_filter` JSON
  embedded in a make/model page such as `https://bringatrailer.com/porsche/911/`.
- **Every query caps at ~10,000 items (277 pages); later pages return empty.** An unfiltered
  query only reaches ~2 months back. Backfill must walk model pages, splitting any model
  with more than 10k results (911 has ~21k) into its sub-model pages.
- Items carry title, url, `timestamp_end`, `current_bid`, `sold_text` ("Sold for" vs
  "Bid to" = reserve not met), `noreserve`, `country_code`, `thumbnail_url`, `year`.
  No mileage or VIN fields.

Still live in the database: the `auctions_before_insert` trigger derives year/make/model from
the URL slug (`/listing/{year}-{make}-{model}-{instance}/`) and tags rows without a leading
year as `source = 'bringatrailer-non-vehicle'`; the frontend filters those out.

### Known data quirks

- `has_reserve` requires inverted logic: `if(noReserve, false, true)`
- Null make/model on a non-vehicle listing is correct behavior, not a bug
- "Mercedes Benz Sl550" model parsing splits incorrectly from URL — known issue, fix later

### Cars & Bids

[Cars & Bids' terms](https://carsandbids.com/terms-of-use/#prohibited-conduct) require
authorization to collect and reuse results for Borsa Auto. Use an approved export
with one JSON object per line. This example uses fictional data.

```json
{"url":"https://carsandbids.com/auctions/ExampleId/2001-example-coupe","title":"2001 Example Coupe","make":"Example","model":"Coupe","year":2001,"ended_on":"2024-02-29","outcome":"bid_to","amount_usd":21000,"has_reserve":true,"bid_count":9,"mileage":42000}
```

Use `sold` for an on-auction sale and `bid_to` for a reserve-not-met result. Leave
canceled and post-auction sales out of this file. Amounts are whole US dollars, dates
are YYYY-MM-DD, and `has_reserve`, `bid_count`, and `mileage` may be omitted when
unknown. Mileage is in miles. The importer uses only the fields shown above.

```bash
node scripts/ingest/cars-and-bids.ts .cache/cars-and-bids.ndjson
node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/cars-and-bids.ts .cache/cars-and-bids.ndjson --write
```

The first command validates the entire file locally. The second uses the ingest
Supabase credentials and submits validated results in batches of 500. Existing URLs
are skipped, so the same file can be re-run after a failed import. Imported rows are
available in auction results. Coverage in model pricing and indexes requires a
mapping from Cars & Bids vehicles to Borsa model identities.

## Vercel

- **Project ID:** `prj_CPcP4IfsTsRd9POKCeJ2dBANeCe5`
- **Team:** `team_5LJRCZY7Dahr0J1ATZo8L0OV` (`bdmilar20s-projects`)
- Auto-deploys on push to `main`

## Security

**Keys.** The browser holds only the publishable key (`VITE_SUPABASE_ANON_KEY`), which is
public by design. The secret key (`SUPABASE_SECRET_KEY`, `sb_secret_…`, acts as
`service_role` and bypasses RLS) lives only in GitHub Actions secrets and a gitignored
`.env.local` for ingest; nothing under `src/` or `landing/` may read a non-`VITE_` variable.
Resend and webhook secrets live in Vercel and Supabase Vault (see Landing page interest
notifications). The full git history was scanned with gitleaks on 2026-12-10: no live
secret. One dead Make webhook URL (`hook.us2.make.com/ox8f…`) survives in old commits of
this file; the webhook was deleted with the Make pipeline and the team has none left.

**Database.** Grants are the outer wall and RLS the inner one. Supabase's defaults give
`anon` and `authenticated` every privilege on new `public` relations;
`20261210051628_harden_api_grants.sql` takes them back to what the app uses:
- Market data (`auctions`, `live_auctions`, `model_price_stats`, `collector_car_index`,
  `collector_index_segments`, `model_price_drivers`, `price_model_terms`, taxonomy tables):
  SELECT only. Written by ingest with the secret key.
- `user_garage`, `user_preferences`, `user_watchlists`: CRUD for `authenticated`, own rows
  only (`auth.uid() = user_id`). `rpc/delete_own_account` is SECURITY DEFINER on purpose
  (it deletes the caller's `auth.users` row; refuses without a session or with unpassed MFA).
- Views run as the caller (`security_invoker`) and are read-only. A view without it runs as
  `postgres`, which bypasses RLS; before the 2026-12-10 migration `index_sales` let the
  public key DELETE `auctions` rows through `/rest/v1/index_sales`. Internal views
  (`clean_sales`, `index_sales`, `index_segment_members`) are not exposed at all.
- `waitlist` takes no API writes since the form was retired; `waitlist_private` is not
  exposed. Functions pin `search_path`.

**New table or view checklist:** enable RLS; add a SELECT policy if the client reads it;
`revoke insert, update, delete, truncate on … from anon, authenticated` unless the client
writes it; create views `with (security_invoker = true)`; then run the Supabase security
advisor (`get_advisors`) and expect no ERROR.

**Auth.** Email one-time code plus Google and GitHub OAuth; email confirmation is on.
Post-login redirects go through `safeNext` (`src/lib/authProviders.ts`), which accepts only
same-origin paths.

**Edge.** `vercel.json` sends a CSP (`script-src 'self'`; `connect-src` to the Supabase
project only; fonts from Google; images only from Wikimedia Commons and the Google/GitHub
avatar hosts, never BaT's CDN, whose terms forbid hotlinking), HSTS, `nosniff`,
`X-Frame-Options: DENY` / `frame-ancestors 'none'`, a strict referrer policy and a
Permissions-Policy, on both Vercel projects. A new external script, API or websocket host
must be added to the CSP or it is blocked. `api/waitlist-notification.ts` accepts only
HMAC-signed requests from the database (5-minute window, 32 KB cap).

**CI.** Workflows that hold the secret key run with `contents: read`, pin actions to commit
SHAs, and pass inputs through `env`, never `${{ }}` inside `run:`.

## Available MCP connectors

Claude Code sessions have direct tool access to: Supabase (SQL, migrations, edge functions),
Vercel (deployments, build/runtime logs), Make and Apify (no longer used by the pipeline), plus GitHub via `gh`, Google Drive/Gmail/Calendar, Spotify.

## Roadmap notes

- **Monetization (planned):** modular subscription — pay per feature, not flat tiers. Target
  communities: r/classiccars, r/porsches, r/JDM, enthusiast forums.
- **Planned data sources:** Hagerty Price Guide (primary index reference), Cars and Bids
  (JS-rendered SPA — needs paid Apify actor), RM Sotheby's, Gooding & Company, Mecum, Bonhams.

## Key decisions & history

- Cars & Bids abandoned as first scraping source — JS-rendered SPA, no free scraper
- BaT chosen: WordPress/server-rendered, 230k+ completed auctions, audience overlap
- Make HTTP module can't scrape JS-rendered sites — that's why Apify was used (pipeline retired 2026-12-08)
- Lovable.dev did initial scaffolding — all development now in Claude Code
- Schema-before-scraping discipline: audit and fix schema before running the scraper
- RLS enabled with no policies = silent zero-row returns — always check before frontend wiring
