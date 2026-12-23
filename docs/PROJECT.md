# Borsa Auto — Project Reference

Deep reference for infrastructure and data. `AGENTS.md` holds the always-loaded rules; this
file is read on demand when working on the pipeline, database, or deployment. Decisions and
their reasons live in `docs/adr/`. Update this file when infrastructure changes.

## Overview

Borsa Auto is market data for collector cars: every completed Bring a Trailer auction since
2014, cleaned, priced per model by month, and chained into an index family.

- **App:** https://borsa-auto.vercel.app · **Landing:** https://www.borsaauto.com
- **Repository:** https://github.com/bdmilar20/Borsa-Auto

## UI design principles

- Dark, true-black ground; bold price numbers are the hero element on every screen.
- Monotone greys; green and red only for up and down ([ADR 0008](adr/0008-monotone-palette.md)).
- Data density over empty space; no decoration for its own sake.
- References for layout and interaction (Bloomberg, Koyfin, TradingView, Classic.com,
  Hagerty) are tabulated in `docs/plans/ui-overhaul.md`.

## Tech stack

- **Frontend:** React 18 + TypeScript, Vite, Tailwind CSS, shadcn/ui + Radix, Recharts,
  React Router v7, TanStack React Query (use for ALL Supabase queries)
- **Backend/infra:** Supabase (Postgres, auth, RLS, pg_cron), Vercel (hosting, auto-deploy
  on push to `main`), GitHub Actions (CI and data contracts; ingest by hand)
- **Testing:** Vitest unit tests (`npm test`), including SQL ↔ TypeScript parity tests that
  read the migrations (see Operational gotchas); Playwright smoke tests (`npx playwright test`)
  boot Vite with dummy env vars and stub every Supabase request

## Environment variables

Set in Vercel and in a local `.env` (gitignored). `.env.example` holds both browser-safe
values, so `cp .env.example .env` is enough:

```
VITE_SUPABASE_URL=https://djriaznvhxxpmguupaui.supabase.co
VITE_SUPABASE_ANON_KEY=<the project's anon (publishable) key>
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
| car_model_id, model_id | bigint | legacy taxonomy links (nullable); never set by the BaT ingest |
| make / model / year | text / text / bigint | parsed from URL slug (see quirks) |
| title | text | listing title, HTML entities decoded |
| outcome | text | `sold` or `bid_to` (reserve not met; the price is the high bid) |
| bat_listing_id / bat_model_slug | bigint / text | BaT's listing ID and model page |
| model_slug / model_name / model_make | text | resolved model after variant rules ([ADR 0005](adr/0005-split-bat-model-pages-into-variants.md)); **every app read keys on `model_slug`** |
| is_priced | boolean | vehicle lot and stock example ([ADR 0004](adr/0004-price-stock-vehicle-lots-only.md)) |
| sold_price / sold_price_usd | bigint | final sale price / USD equivalent |
| mileage | bigint | nullable |
| url | text | **UNIQUE — used as upsert key** |
| photo_url | text | BaT listing thumbnail. **Stored, never rendered**: BaT's terms forbid in-line linking (ADR 0010) |
| sold_date | date | auction end date (UTC) |
| has_reserve | boolean | inverted from BaT's `noreserve` |
| reserve_met | boolean | |
| bid_count | bigint | null for BaT rows (the feed has no bid count); set by the Cars & Bids importer |
| location | text | `country_code` from BaT |
| condition_notes | text | never populated |
| matching_numbers, original_engine, repainted, modified, high_mileage, full_history_docs | boolean | condition flags; never populated (BaT's feed carries none) |
| source | text | `bringatrailer` on every row today; the Cars & Bids importer writes `carsandbids` |
| currency | text | default `"USD"` |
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

#### Unused scaffold tables

`car_models`, `price_history`, `market_indexes`, `similar_cars` and `value_impact_factors`
come from the April scaffold and hold a few dozen placeholder rows each. Nothing in `src/`
or `scripts/` reads or writes them; RLS is on with no read policy, so the public key sees
nothing. Dropping them is a pending cleanup.

#### `model_price_stats` (materialized view)

One row per `model_slug` (a BaT model page, split by the variant rules of
[ADR 0005](adr/0005-split-bat-model-pages-into-variants.md)): modal make/model, year range, `sales_total`, `sales_12m`,
`last_sale_date`, `first_month`, and `monthly_median` (60 nullable points ending this month;
each is the median `sold_price_usd` of sold auctions in that month and the two before).
Refreshed at :07 every hour by pg_cron job `refresh-model-price-stats` (concurrently, so reads
never block). Granted SELECT to anon. First defined in
`supabase/migrations/20261209024200_model_price_stats.sql` and redefined three times since;
the current definition is in `20261209190000_model_variants.sql`.

Rebuilt by `20261209140000_model_price_stats_vehicle_lots.sql` (applied 2026-12-09): it counts
only lots where `public.is_vehicle_lot(title, slug)` is true. BaT files parts, manuals, signs,
children's rides, bare trailers, replicas and "300SL-Style" conversions under model pages, and
the ingest stores them as sales (a $43k trailer under the Ford GT made "+2686%"). The rule is
title-based and narrow (494 of 255,657 rows on 2026-12-11); broad price or year heuristics were measured and
rejected (see the migration header). It also adds `monthly_count` (sales behind each rolling
median), which the client uses to refuse movers whose endpoints rest on fewer than 5 sales.

#### `collector_index_segments` (materialized view) and `collector_car_index` (view)

The Borsa Collector Car Index family ([ADR 0003](adr/0003-chained-index-in-postgres.md)):
one row per segment per month from 2020-01 (= 100), for the headline `Market` and eight
segments (five countries of origin, three price tiers). Each month's change is the weighted geometric
mean of per-model price relatives (rolling 3-month median this month / last month), using
models with 5+ sold auctions in both windows, weighted by sold count over the prior 12
months; relatives outside 0.5–2 dropped; under 10 models (6 for a segment) the level carries
forward and `published = false`. The current month has `provisional = true`. It reads the
filtered sales base `index_sales`: stock vehicle lots sold in USD (`clean_sales`), collector
cars only (`is_collector_car`). Refreshed at :12 hourly by pg_cron job `refresh-collector-index-segments`.

`collector_car_index` is a plain view of the `Market` rows, kept under its original name for
the dashboard and `/methodology`. Both are defined in
`supabase/migrations/20261209150000_index_segments.sql`, which replaced the original
materialized view of `20261209030157_collector_car_index.sql`. The parameters are mirrored in
`src/lib/collectorIndex.ts` (`INDEX_PARAMS`) so `/methodology` quotes the real numbers;
change both together.

#### Data quality (`/data`)

`data_quality_cells` (materialized view) classifies every `auctions` row into one stage
(`reserve_not_met`, `no_result`, `non_usd`, `unmapped`, `not_vehicle`, `replica`, `project`,
`modified`, `race`, `priced_other`, `index`) by sale year, make and whether a mapping rule
placed it. `priced_other` + `index` equals `clean_sales`. `data_quality_metrics` holds outlier,
mapping and refresh counts. Both refresh daily at 07:40 UTC (pg_cron job
`refresh-data-quality`, after the 06:17 ingest); the title regexes take about 30 s over the
table, which is why this is not live. The page reads four `security_invoker` views over them
(`data_quality_funnel`, `_by_year`, `_by_make`, `_currencies`) and calls
`data_freshness()`, a SECURITY DEFINER function that exists only to read `cron.job_run_details`
for the anon role and returns timestamps. `comparable_exclusion_reason(title)` must use the
same patterns as `is_comparable_sale`; the page's self-check counts any row where they disagree.
Defined in `supabase/migrations/20261210070000_data_quality.sql`.

##### Source profile (`auctions`, measured 2026-12-11)

A read-only profile of all 255,657 rows. It follows the dbt / Great Expectations vocabulary:
null rate, uniqueness, accepted values and ranges, and freshness. The rule column says
what enforces each result today.

| Check | Measured | Rule and where it lives |
|---|---|---|
| Duplicate listings | 0 duplicate `url`, 0 duplicate `bat_listing_id`; also 0 after lower-casing and dropping the trailing slash and scheme | `UNIQUE (url)` constraint (the upsert key) |
| Near-duplicates | 147 pairs of sold lots with the same title and price within 30 days. All have distinct listing ids and consecutive URL numbers, so they are treated as separate cars; none were on the same day | None; not confirmed as duplicates |
| Nulls in `year`, `make`, `model`, `url`, `sold_date`, `outcome`, `sold_price`, `currency`, `bat_listing_id` | 0 each | The ingest trigger drops yearless rows ([quirks](#known-data-quirks)) |
| Null `model_slug` | 20 rows (no BaT model page) | Unpriced: the `unmapped` stage of the funnel |
| Null `sold_price_usd` | 588 rows, all `EUR` or `GBP` | By design: non-USD lots are kept and never priced (`non_usd` stage) |
| Outcome values | `sold` 200,973, `bid_to` 54,684: sell-through **78.6%** | `CHECK` constraint on the values; contract warns outside 60–90% |
| `is_priced` and the exclusion reason agree with the classifier | 0 disagreements each | Contract errors on any (`data_quality_funnel`) |
| Year range | 1886–2027; 0 above sale year + 1 | Contract on `model_price_stats` years (1885 to next year) |
| Sale dates | 2014-07-30 to 2026-12-10; 0 in the future | Contract on `model_price_stats.last_sale_date`; freshness contract on the newest sale |
| Price under $500 | 12 rows, 11 unpriced (project and parts cars). **1 priced**: a $475 Porsche whale-tail spoiler that `is_vehicle_lot` misses | None yet (see below) |
| Price over $20M | 0; the two over $5M are a $6.825M 288 GTO and a $5.36M LaFerrari Aperta, both real | None yet (see below) |
| USD rows where `sold_price_usd` differs from `sold_price` | 0 | None |
| URLs outside `bringatrailer.com/listing/<slug>` | 0 (58 slugs carry percent-encoded Unicode, which is valid) | `CHECK (url ~ '^https://')` |
| Models with too few lots | Of 2,674 models, the median has 23 lifetime sales. 400 have under 5 (965 sales, 0.5% of sold volume) and 338 have none in the last year. Of the 1,642 with a current-month median, 1,142 rest on 1–4 sales | The index needs 5+ in both windows ([ADR 0003](adr/0003-chained-index-in-postgres.md)); a change (movers, variant table) needs 5+ sales at each end. A model's headline price has no minimum and does not show its sample size |

The data contracts read with the anon key, and the anon role has a 3 s
`statement_timeout`. A filtered count over `auctions` takes longer than that, so the table
itself cannot be profiled from the Action. The contract reads the daily
`data_quality_funnel` instead. Column-level checks such as nulls, price bounds and priced
lots under $500 need those counts added to `data_quality_metrics`, which is a migration.

Not to be confused with `model_market_stats`, a plain view from the August taxonomy work that
aggregates by `auctions.model_id`. The BaT ingest never sets `model_id`, so each of its
466 taxonomy rows has a sample size of 0.

#### Research views (materialized, daily)

Behind `/research` ([ADR 0011](adr/0011-research-briefs.md)). `research_results` is a slim
filtered copy of priced results (id, slug, make, outcome, price, month; vehicle lots,
comparable sales, collector cars only) and is not readable by anon. Built from it and
granted SELECT to anon and authenticated:

- `research_scope_members` (kind, key, slug): market, segment tiers (same rule as
  `index_segment_members`), countries, and makes with 100+ sold in the trailing year.
- `research_make_index`: the segment index method per make; the client quotes it only
  when the last twelve months are published with 15+ constituents.
- `research_stats`: sold, bid-to, median, sold value and model count per scope for each
  month since 2020 and for `ttm` / `prior_ttm`.
- `research_top_sales`, `research_price_bands`: top ten sales and eight price bands per
  scope (ttm; also per month for the market).

`public.refresh_research()` (security definer, execute revoked from API roles) rebuilds
them; pg_cron job `refresh-research` runs it at 07:25 UTC, after the 06:17 ingest. It sets `work_mem = 64MB`:
the free-tier disk is tight and the first builds failed with "No space left on device"
on temp files. Defined in `supabase/migrations/20261210120000_research_results.sql` and
`20261210120100_research_briefs.sql`.

### RLS

- Market data with a public read policy: `auctions`, `live_auctions`, `model_photos`,
  `model_price_drivers`, `price_model_terms`, `ingest_runs`, `ingest_alerts` and the
  taxonomy tables (`models`, `model_aliases`).
- Materialized views have no RLS; exposure is the SELECT grant (see Security below).
- `user_garage`, `user_preferences`, `user_watchlists`: owner-only policies for every verb.
- Everything else has RLS on and no read policy, so the public key silently gets zero rows.

### Auth

- Supabase Auth with PKCE: Google and GitHub OAuth, plus a 6-digit email code. Buttons render
  only for providers `GET /auth/v1/settings` reports enabled (`src/lib/authProviders.ts`).
  Optional TOTP; `RequireAuth` shows `MfaChallenge` for aal1 sessions on MFA accounts.
  Account deletion runs `delete_own_account()` (security definer).
- The app (`borsa-auto.vercel.app`) owns the session; the landing site only links to
  `/login` there (`src/landing/config.ts`, override with `VITE_APP_URL`). OAuth returns to
  `/auth/callback?next=`, which rejects off-site targets.
- `RequireAuth` gates every app route except `/login`, `/auth/callback`, `/methodology`,
  `/data` and `/research` (with its briefs).
  It gates the UI only: market data stays readable with the anon key (public BaT results).
  Per-user tables (`user_preferences`, `user_watchlists`, `user_garage`) are readable only
  by their owner under RLS.
- Provider setup: Google OAuth client in GCP project `borsa-auto`; GitHub OAuth App
  "Borsa Auto"; auth email through Resend SMTP from `notifications@borsaauto.com`. Redirect
  allow-list covers production, `borsa-auto-*-bdmilar20s-projects.vercel.app` previews and
  `http://localhost:8080/**`.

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
  A browser submission delivered successfully to the owner's inbox, confirmed by the owner;
  the labeled test entry was removed afterward.
- `api/waitlist-notification.ts` sends all form answers to the owner's inbox through Resend,
  from `Borsa Auto <notifications@borsaauto.com>`. Reply points to the submitter's email.
  This does not send a confirmation email to the submitter.
- Vercel Production variables: integration-managed `RESEND_API_KEY`, `RESEND_EMAIL_DOMAIN`,
  secret `WAITLIST_WEBHOOK_SECRET`, and `WAITLIST_NOTIFY_TO` (the owner's inbox, kept out of
  the repo; the function answers 503 without it). The matching secret is in Supabase Vault as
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

### Schedule at a glance (UTC)

| When | Where | What |
| --- | --- | --- |
| 06:17–06:42 daily, every 5 min | pg_cron `ingest-daily` → Edge Function `ingest` | `daily.ts`: new BaT results from the last 3 days → `auctions` ([ADR 0015](adr/0015-schedule-ingest-in-pg-cron.md)) |
| :07 hourly | pg_cron `ingest-live` → Edge Function `ingest` | `live.ts`: running auctions → `live_auctions` |
| :07 hourly | pg_cron `refresh-model-price-stats` | `model_price_stats` |
| :12 hourly | pg_cron `refresh-collector-index-segments` | the index family |
| 07:10 daily | pg_cron `refresh-price-model` | `price_model_terms`, `model_price_drivers` ([ADR 0006](adr/0006-hedonic-price-model.md)) |
| 07:25 daily | pg_cron `refresh-research` | research views ([ADR 0011](adr/0011-research-briefs.md)) |
| 07:40 daily | pg_cron `refresh-data-quality` | `/data` views |
| 07:50 daily | GitHub Actions | `npm run check:data`: data contracts on the published views ([ADR 0014](adr/0014-data-contracts-on-the-public-api.md)) |
| :23, :53 | pg_cron `ingest-watchdog` | opens an alert and restarts the job when either ingest is late ([ADR 0012](adr/0012-ingest-watchdog-in-pg-cron.md)) |

On insert, triggers resolve each row to a model (`model_slug`) and flag whether it is
priced; every view downstream reads those columns. The daily jobs run after the 06:17
ingest, so the price model, research briefs and `/data` include that morning's results. If
the ingest fails, they rebuild on the previous day's data and the watchdog opens an alert
and restarts it.

### Sources

Bring a Trailer results, read from BaT's own undocumented JSON endpoint
([ADR 0001](adr/0001-ingest-bat-results-feed.md)). Scripts in `scripts/ingest/` use only the
Node standard library and run as TypeScript under Node 26. Every request has a timeout and
retries transient failures with jittered backoff, and every BaT item is checked against the
fields ingest reads before it becomes a row; a feed that changes shape fails the run
([ADR 0013](adr/0013-validate-and-retry-ingest-without-dependencies.md)). Parser tests run
against trimmed BaT payloads in `scripts/ingest/fixtures/`.

| Job | Script | Schedule |
| --- | --- | --- |
| Backfill all history (resumable, hours) | `backfill.ts` (+ `load.ts` for `--dry-run` files) | manual |
| New results from the last few days | `daily.ts` | pg_cron `ingest-daily`, from 06:17 UTC ([ADR 0015](adr/0015-schedule-ingest-in-pg-cron.md)); `.github/workflows/ingest.yml` by hand |
| Running auctions | `live.ts` → `live_auctions` | pg_cron `ingest-live`, hourly ([ADR 0009](adr/0009-hourly-live-auction-sync.md), [0015](adr/0015-schedule-ingest-in-pg-cron.md)); `.github/workflows/live-auctions.yml` by hand |
| Cars & Bids authorized export | `cars-and-bids.ts` | manual |

Manual ingest commands use the local env files and Node 26. Run the resumable backfill with
`node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/backfill.ts`
and optionally add `--dry-run` or `--limit-models=N`; its state is
`.cache/bat-backfill.json`, and a dry run writes `.cache/bat-backfill.ndjson`. Load that
file with `node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/load.ts
[.cache/bat-backfill.ndjson]`. Run the manual daily or live jobs with
`node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/daily.ts
[--days=3]` or `node --env-file-if-exists=.env --env-file-if-exists=.env.local
scripts/ingest/live.ts [--dry-run]`. Run the public data contracts with `npm run check:data`.

Scheduled runs go through the `ingest` Edge Function (`supabase/functions/ingest/`), which
imports `runDaily` and `runLive` from these scripts and runs on Supabase's Deno runtime.
pg_cron calls it through `public.invoke_ingest(job)` with the Vault secret `ingest_secret`;
the function answers 202 and finishes in the background. A function run has 150 s, so
`runDaily` stops after `DAILY_BUDGET_MS` (100 s) and the next call five minutes later carries on.
Deploy it with
`supabase functions deploy ingest --no-verify-jwt` (the CLI bundles the relative imports).
The manual workflows need repo secrets `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. The daily
run also keeps the free Supabase project from auto-pausing.

### Run health

Both ingest jobs report through `scripts/ingest/runlog.ts`.

- **Logs**: scheduled runs log to the `ingest` Edge Function's logs in the Supabase
  dashboard; a manual workflow run also writes a job summary on its Actions page: fetched, inserted, skipped (and removed for the
  live sync), latest auction date in the database, duration.
  "Inserted" is what the table kept: the insert trigger silently drops lots with no model
  year (signs, wheels, luggage; 30–40 a day), and those count as skipped.
- **`ingest_runs`** gets a row per run, including failures: `status` is `succeeded`,
  `stale` (ran, but the data is behind) or `failed` (threw). Anon can read counts and
  timestamps; `error` and `github_run_id` are service-role only. It outlives GitHub's
  90-day log retention.
- **Freshness fails the run** (status `stale`). `daily.ts` fails
  when the newest sale is more than `FRESHNESS_MAX_DAYS` (3) old: a run can succeed and add
  nothing. A job that never starts cannot report itself, so the hourly `live.ts` also fails
  when the daily ingest has not succeeded for 36 h, at most once per 20 h.
- **`data_freshness()`** (shared with `/data`) now judges the results ingest by its last
  successful run, falling back to the newest row written. The app footer's "Data as of"
  line is its `latest_result`, and adds "update delayed" when results are late.
- **Why the schedule left GitHub** ([ADR 0015](adr/0015-schedule-ingest-in-pg-cron.md)).
  GitHub's cron is best effort, and here it mostly did not fire. GitHub
  [documents](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
  that scheduled runs "can be delayed" under load and that queued ones "may be dropped"; it also
  disables schedules after 60 days without commits in a public repo. Measured with
  `gh run list --event schedule` on 2026-12-11 at 12:20 UTC:

  | Workflow | On main since (UTC) | Slots due | Started on schedule |
  | --- | --- | --- | --- |
  | Daily ingest, 06:17 | 2026-12-09 02:34 | 3 | 1, and that one 16 h 16 min late (12-10 22:33) |
  | Live sync, :07 hourly | 2026-12-09 19:04 | 42 | 2 (12-10 08:17, 12-11 02:32) |

  Every other run was started by hand (`workflow_dispatch`). Both crons already avoided the
  top of the hour, which is GitHub's only advice. Since 2026-12-12 pg_cron schedules both
  jobs, as it already did every refresh.
- **Watchdog** ([ADR 0012](adr/0012-ingest-watchdog-in-pg-cron.md)). pg_cron
  job `ingest-watchdog` (:23 and :53) runs `ingest_watchdog()`, which opens a row in
  `ingest_alerts` when the results ingest is 36 h old or the live sync 2 h old, restarts the
  job through `invoke_ingest` (live at most hourly, daily at most every 6 h), and resolves
  the alert when output arrives. The function's HTTP status is stored on the alert (202
  accepted, 403 secret mismatch). `/data` lists the latest alerts.
- **Data contracts** ([ADR 0014](adr/0014-data-contracts-on-the-public-api.md)).
  `.github/workflows/data-contracts.yml` runs `npm run check:data` (`scripts/checks/`) at
  07:50 UTC, after the daily refreshes. It reads the index, segment and model-price views
  through the public API, as the app does, and fails the job on a broken contract (gaps,
  duplicates, a missing segment, a stale month, a revoked grant). It checks `auctions`
  through `data_quality_funnel`; what it cannot reach is listed under
  [Source profile](#source-profile-auctions-measured-2026-12-11).

Results endpoint: `POST https://bringatrailer.com/wp-json/bringatrailer/1.0/data/listings-filter`.

- Body: `{"page":n,"per_page":60,"get_items":1,"get_stats":0,"sort":"td","base_filter":{...},"filter":{"keyword_pages":[]}}`.
  `base_filter.keyword_pages` is a list of BaT page IDs, copied from the `base_filter` JSON
  embedded in a make/model page such as `https://bringatrailer.com/porsche/911/`.
- **Every query caps at ~10,000 items (167 pages of 60); later pages return empty.** An unfiltered
  query only reaches ~2 months back, so the backfill walks model pages and splits any model
  with more than 10k results (911 has ~21k) into its sub-model pages.
- `per_page` above 60 is rejected, and very small values return HTTP 400; `sort` accepts
  only a short allowlist (`td` works).
- Items carry title, url, `timestamp_end`, `current_bid`, `sold_text` ("Sold for" vs
  "Bid to" = reserve not met), `noreserve`, `country_code`, `thumbnail_url`, `year`.
  `year` is null on every item as of 2026-12-11; the insert trigger reads it from the URL.
  No mileage or VIN fields.

The retired Apify → Make.com pipeline (Make scenario `5342118`, deleted 2026-12-08) wrote
the first rows; all 286 were deleted before the backfill.

Still live in the database: the `trg_auctions_before_insert` trigger derives year/make/model from
the URL slug (`/listing/{year}-{make}-{model}-{instance}/`) and silently drops a row with no
year in either (a sign, a lamp), so `auctions` holds no yearless listings. The daily
ingest's "inserted" count includes those dropped rows.

### Known data quirks

- `has_reserve` is the inverse of BaT's `noreserve` flag (`scripts/ingest/bat.ts`).
- `sold_date` is the UTC date of the auction's end, so one ending after 7 pm US Eastern is
  dated the next day.
- Every row has a make, model and year (0 nulls on 2026-12-11), non-vehicle lots included:
  make and model come from the URL slug, and the trigger drops a row without a year.
- The URL-slug parse splits some names wrongly ("Mercedes Benz Sl550"). It only affects
  the slug-derived `make` / `model` columns: pricing keys on `model_slug`, which comes from
  BaT's model page.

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

## Performance

**Measuring.** Lighthouse via PageSpeed Insights (pagespeed.web.dev; the keyless API's daily
quota runs out quickly) against the live sites. The dashboard and other app routes need a
session, so PSI only reaches the public pages; for those, profile a local `vite preview`
build under 4x CPU throttling with Playwright and the CDP Profiler.

**Scores** (PSI performance score; before = 2026-12-10 after route splitting, #28; after
= 2026-12-11 on production with #45, #46 and #47):

| Page | Mobile before | Mobile after | Desktop before | Notes (mobile after) |
|---|---|---|---|---|
| Landing (`borsaauto.com`) | 88 | 89 | 99 | LCP 3.7 s (hero paragraph), TBT 70 → 10 ms |
| `/login` | 99 | 100 | 100 | |
| `/methodology` | 54 | 85 | 61 | TBT 10.5 s → 20 ms; LCP 4.2 s, text in the lazily loaded route chunk |
| `/data` | 62 | 93 | 70 | TBT 10.1 s → 0 ms |
| `/research` | 48 | 92 | n/a | TBT 10.7 s → 0 ms, CLS 0.26 → 0.04 |

Every app page lost ~10 s to one long task: the search palette's model list (loaded on
idle on every page) built a new `Intl.DateTimeFormat` per month label, over every model's
monthly series. Fixed by one cached formatter and label per month (`src/lib/marketModel.ts`);
classifying each model also compiled a RegExp per pattern per call (`src/lib/carContext.ts`).
Local build, 4x CPU, total blocking time before and after:

| Page | Before | After |
|---|---|---|
| `/methodology` | ~23 s long task | 90 ms |
| `/data` | ~10 s | 0 ms |
| `/dashboard` (signed-in stub) | 1,175 ms | 294 ms |

The Geist stylesheet now loads from `<link>` tags with preconnects in both HTML files
instead of an `@import` in the CSS.

**Open opportunities** (by Lighthouse's estimate):

- Unused JS on the landing page: vendor-charts (59 KiB unexecuted) and vendor-supabase
  (48 KiB). Both are used: recharts draws the hero chart (already a lazy chunk, not
  preloaded) and the shared Supabase client reads the hero and coverage figures. The
  unexecuted part is recharts internals and supabase-js auth, realtime and storage code.
  Removing it means a lighter chart or a PostgREST-only client beside the shared one;
  not done.
- LCP on the landing page (3.7 s) and `/methodology` (4.2 s): the LCP text paints only
  after the route's JS chunk loads.

The search palette's model list (~357 KB) is fetched on search intent (hover, focus or
open), no longer on every page (#47). Lighthouse CLI (`npx lighthouse`) was not used: it is
not a dependency and fetching it ad hoc was declined.

## Vercel

- **Project ID:** `prj_CPcP4IfsTsRd9POKCeJ2dBANeCe5`
- **Team:** `team_5LJRCZY7Dahr0J1ATZo8L0OV` (`bdmilar20s-projects`)
- Auto-deploys on push to `main`

## Security

**Keys.** The browser holds only the publishable key (`VITE_SUPABASE_ANON_KEY`), which is
public by design. The secret key (`SUPABASE_SECRET_KEY`, `sb_secret_…`, acts as
`service_role` and bypasses RLS) lives only in GitHub Actions secrets and a gitignored
`.env.local` for ingest; the `ingest` Edge Function uses the service-role key Supabase
injects into its environment and takes calls only with the Vault secret `ingest_secret`; nothing under `src/` or `landing/` may read a non-`VITE_` variable.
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
- Functions: Postgres grants EXECUTE to `PUBLIC` by default, and `anon` inherits it, so
  revoking from `anon` alone does nothing. Internal functions are revoked `from public`
  (`20261211010208`). Callable by the public key on purpose: read-only helpers and
  `rpc/data_freshness`, which is SECURITY DEFINER because it reads `cron.job_run_details`
  and returns only timestamps.
- Link targets the app renders from the database (`auctions.url`, `live_auctions.url`,
  `model_photos` URLs) are constrained to `https://`, so a `javascript:` URL in a source
  feed can't reach an `href`. The ingest drops such rows before the insert.

**New table or view checklist:** enable RLS; add a SELECT policy if the client reads it;
`revoke insert, update, delete, truncate on … from anon, authenticated` unless the client
writes it (materialized views too); `revoke execute on function … from public` for any
function the client must not call; create views `with (security_invoker = true)`; then run the Supabase security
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

## Roadmap notes

- **Data sources beyond BaT:** every realistic source, its terms and who to ask is in
  `docs/data-sources.md`. Cars & Bids needs authorization; the importer is ready.
- **Monetization (planned):** modular subscription, priced per feature rather than tiers.

## History

- Scaffolded with Lovable.dev in April 2026; all development since in Claude Code and other
  coding agents, working from `AGENTS.md`.
- Product changes by date: `CHANGELOG.md`. Decisions and rejected alternatives: `docs/adr/`.

## Operational gotchas

Things that have cost a debugging round before.

- **Paired definitions.** Change both halves together: `INDEX_PARAMS` in
  `src/lib/collectorIndex.ts` ↔ the `params` CTE in `20261209150000_index_segments.sql`; `isCollectorCar` in
  `src/lib/carContext.ts` ↔ SQL `is_collector_car`; the make → country table in
  `src/lib/marketIndexes.ts` ↔ SQL `index_make_country`; SQL `is_comparable_sale` ↔
  `comparable_exclusion_reason` (the `/data` self-check flags drift); the stage list in
  `src/lib/dataQuality.ts` ↔ the `data_quality_cells` migration; any migration ↔
  `src/integrations/supabase/types.ts` (regenerate with Supabase `generate_typescript_types`).
  `src/lib/sqlParity.test.ts` and `marketIndexes.test.ts` fail CI when any other pair drifts.
- **PostgREST caps responses at `max-rows` (1,000).** `select=make` on `auctions` returns
  1,000 arbitrary rows, not every make. Read aggregates from `model_price_stats`.
- **Browser storage is optional.** Unreadable storage counts as empty, so private browsing
  cannot break a page. A settings, garage or list save that storage refuses fails and says so.
- **Data on the device.** `src/lib/deviceStore.ts` keeps settings, lists, garage and stars under
  `borsa.device.<store>.<user id or nobody>`, each record naming its owner. Changes run under
  the `borsa.device` Web Lock across tabs. The first account to sign in marks the "nobody"
  record with its owner before copying it to the account key. An interrupted claim resumes
  for that owner. Browsers without Web Locks leave unowned records unclaimed. Garage and
  watchlist copies stay on the device until the server returns them. A copy that differs from the
  account's moves to `borsa.device.<store>.conflict.<user id>`, which is kept but never uploaded.
  The older `borsa.prefs.v1`, `borsa.garage.v1`, `borsa.watchlists.v1` and `borsa.watchlist.v1`
  keys cannot prove an owner, so they stay stored but are never read.
- **Saved data and waiting edits.** The query cache holds only what the server returned. Screens
  add the pending mutations on top (`useSaved`, `useEdit` in `src/lib/preferences.ts`), so a
  failed edit disappears alone, and a refresh waits until no save is queued.
  `useSignOut` waits up to five seconds for the account's pending settings, garage and watchlist
  edits (excluding device-backed stars) and asks for confirmation on failure or timeout.
  `src/lib/saveGate.ts` holds every write while a sign-out is under way, then sends or drops it.
  An edit to a list in the settings is a function applied to the row read just before the save, so
  a refused choice is not sent again with the next one.
- **OAuth callbacks.** `useSupabaseAuthState` clears `loading` on the first auth event.
  `AuthCallback` redirects errors to login immediately. Otherwise a session sends the
  user to `safeNext(next)`. Without either, it waits while loading or while a nonempty
  `code` remains in the query, even after loading ends. Otherwise it redirects to login.
- **Stars.** A star is a waiting edit (`src/lib/watchlist.ts`) kept on the device until the
  account's default list confirms it. Where available, a separate Web Lock per account
  serializes sync across tabs. Each save reads the list, rechecks pending edits and writes
  only if `updated_at` has not moved, so another device's stars survive. A new default
  list uses the user's ID as its row ID, so a second one cannot be created at the same time;
  older duplicates are merged into the first.
- **Chunk reloads.** `src/main.tsx` uses a sessionStorage guard when an old tab requests a
  hashed chunk removed by a deploy. The first `vite:preloadError` sets the guard,
  prevents the default error and reloads. Further errors pass through until window
  `load` clears the guard, so later failures can reload again.
- **Statement timeouts.** The API roles are short: `anon` 3 s and `authenticated` 8 s
  (`statement_timeout` role settings), so any public read must hit an index or a
  materialized view; a filtered count over `auctions` fails with HTTP 500. MCP requests
  time out at about two minutes, so heavy recomputes (`apply_model_slug_rules`) run in
  ~40k-id batches.
- **Migrations extend an existing hosted database**; the folder is not a complete baseline.
  A few were applied in pieces (noted in each file); the file is the live definition.
- **Two Vercel projects build from this repo** (`borsa-auto` → `dist`, `borsa-auto-landing-page`
  → `dist-landing`). A push to `main` deploys both.
- **Landing build:** `vite.config.landing.ts` needs `envDir: __dirname` (Vite defaults it to
  `root`), and the entry must live inside `landing/`.
- **Screenshots:** with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`, run
  `npx playwright test -c scripts/screenshots/capture.config.ts`; captures go to
  `scripts/screenshots/out/`.
- **Playwright reuses a server already on :8080.** If another worktree holds the port, set
  `PLAYWRIGHT_PORT=8093`. A server started with `VITE_DEV_AUTH_BYPASS=1` (local signed-out
  review, `.env.local` only, dev builds only) fails the auth tests; stop it first.
- **Smoke tests:** signed-in tests must stub the `user_*` tables and mark the user
  onboarded, or the app redirects to `/welcome`.
- **Recharts 3** reports `activeTooltipIndex` as a string, and its `accessibilityLayer`
  puts a focus box on the SVG; it is off, and the chart wrapper owns keyboard focus.
- **Component invariants.** `src/components/layout/TopNav.tsx` handles the command shortcut
  in capture phase so chart keyboard handling cannot swallow it. `src/components/shared/WatchStar.tsx`
  always shows watched stars and also shows unwatched stars on touch devices with `hover: none`.
  `src/components/dashboard/screener/ScreenerRow.tsx`
  keeps the model link as the keyboard path while row clicks remain a mouse shortcut.
- **Chart and sample rules.** `src/components/car/MileageScatter.tsx` caps the mileage axis
  by rounding the greater of 1,000 miles and the 98th percentile of plausible mileages
  up to a tick. If at least 15 sold records have plausible mileage, it computes five median
  bands from all such records, including off-chart sales. It displays only bands whose median
  mileage falls within the axis.
  In `src/components/charts/stockChartModel.ts`, `describeView` withholds the change if either
  endpoint reports fewer than five sales. `readoutFor` computes single-series changes for the
  visible range, hover and measurement without checking endpoint counts.
- **Layout stability.** `src/components/car/CarStatStrip.tsx`, `src/components/car/ModelPhoto.tsx`,
  `src/components/dashboard/HeadlineIndex.tsx`, and `src/components/dashboard/MarketSnapshot.tsx`
  reserve loading or caption space to limit movement. With empty results, `CarStatStrip`
  drops four loading tiles, so the remaining two can occupy fewer rows on narrow screens.
- **Starter watchlist.** `src/components/onboarding/starter.ts` excludes zero-volume models
  in every tier, even if the list stays short. There is no last-resort fill.
- **Optical sizing.** `BrandMark` in `src/components/brand/BrandLogo.tsx` snaps the requested
  size and SVG grid to the nearest of 16, 24, 32, 48 or 64 px (ties round down). The two
  smallest grids use flat tint in place of stripes to keep the weave crisp.
- Running `dev` and `dev:landing` together can break the landing with "Invalid hook call"
  (shared Vite dep cache). Restart the landing server.
- `public/landing/*.webp` are captures of the app that the landing site crops (boxes in
  `src/landing/components/Product.tsx`), and `public/og-image.jpg` is the 1200x630 share
  image cut from the dashboard capture. The README images live in `docs/images/`.
  Regenerate them with `scripts/screenshots/` when the app's look changes.
- **Route chunks.** The app entry loads the shell, auth and skeletons. Pages and their chart dependencies load on demand. Alongside session startup, `App.tsx` starts the same dynamic import used by React lazy for a matching first path segment (dashboard at root). A brief preloads Research, then loads ResearchBrief separately. Callback and 404 have no matching prefetch.
- **Query freshness.** Hourly market refreshes make refetching on window focus wasteful. The app defaults to five minutes fresh and thirty minutes in the inactive cache. Hooks can override these defaults.
- **Responsive panels.** At 1024px and up AppLayout docks the right panel beside the page, with the car photo at its head. Below that, CarDetail moves the photo above the chart and the other panel content below the page content. The four tabs scroll horizontally. BrandPage positions the table scroller to contain its visually hidden header on phones.
- **Dashboard layout.** Live media queries select one column in grid reading order below 1024px, lg from 1024px and xl from 1920px. Use visible panel contents as the layout dependency because the array is recreated each render. Comfortable and compact padding/row heights are 16/52px and 10/36px respectively.
- **Public reports.** Methodology reserves 490px for the chart frame and 466px from sm up to keep the copy still during loading (checked at 412 and 1280px). The current parameter pair is the segments migration above and `INDEX_PARAMS`.
- **Data quality.** The report combines five `data_quality_*` views with the `data_freshness` RPC and up to five newest `ingest_alerts`. The client derives shares, count differences and freshness information. Neutral share bars encode the fraction by length alone, clamped to 0–100%. Landing coverage uses the same `data_quality_by_year` rows.
- **Research layout.** Keep archive links at least 24px high and reserve three rows on phones, two from sm and one from lg. Match loading heights to twelve make rows plus Show all and to wrapping segment notes at 375/640/768/1024px. Briefs reserve a scope line even before resolution and size the summary and chart placeholders for 375/640/768px widths.
- **Landing bundle.** The separate landing entry serves only home, Privacy, Terms and its 404. Keep app pages out of it. Hero loads the shared dashboard index chart lazily so the headline and actions can paint first. Coverage uses available data even on a failed background refresh, while Hero hides its panel on error.
- **Origins and credits.** Login and signup use the app origin (`VITE_APP_URL`) that owns the session. App links to Privacy and Terms use the marketing origin (`VITE_SITE_URL`). Keep the footer contact and Terms address together in `src/landing/config.ts`, along with the copyright year, entity and footer link to Bring a Trailer results. Methodology credits Bring a Trailer directly in its copy.
- **Landing layout.** Inherit the app's neutral tokens and Geist typography. Use Geist Mono for figures, wordmark, uppercase labels and buttons. The shell caps at 1280px, then 1440px from 1920px. Footer columns stay inside it while outer rules and wordmark span the viewport.
- **Product crops.** Capture real production data and describe shipped features only. Enter crop boxes in source image pixels. Scale the image by image width / crop width and offset by the negative crop origin divided by the corresponding crop dimensions, in percentages.
- **Free beta legal copy.** Privacy and Terms are starter texts without legal review. Have counsel review before charging or expanding collection and revisit Privacy before adding analytics. Its password and browser-only storage claims are stale. Login offers OAuth and email codes, and signed-in watchlists and preferences can sync to Supabase. Legacy waitlist entries remain inaccessible to browser clients.
- **Auction cards.** The pulsing dot beside the live countdown marks a running auction. The bid is an hourly snapshot. Follow the whole-card link to BaT for current bids, bidder counts and comments.
- **Onboarding.** Focus the heading on each step. Skip clears just that question. Only Skip for now and final submission save completion. A successful preference write precedes starter stars and garage inserts. Watchlist mutations run without blocking navigation, while each new garage car is awaited.
