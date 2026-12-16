# 0014. Check data contracts on the public API with a dependency-free script

- Status: Accepted
- Date: 2026-12-11
- Governed code: `scripts/checks/data.ts`

## Context

The app and `/methodology` publish a few views: the index (`collector_car_index`,
`collector_index_segments`), model prices (`model_price_stats`) and `data_freshness()`. Unit
tests cover the client code and the ingest parsers. Nothing checks the published data
itself. A refresh that stops, a migration that drops a month, a negative median or a revoked
grant would show on the live site before anyone noticed. The ingest's own freshness check
([ADR 0012](0012-ingest-watchdog-in-pg-cron.md), `runlog.ts`) sees only raw sales, not the
views derived from them.

The usual tools for this:

- **dbt tests:** `not_null`, `unique`, `accepted_values`, `relationships`, and
  `source freshness` with `warn_after` / `error_after`.
- **Soda checks:** `row_count`, `missing_count`, `duplicate_count`, `freshness`.
- **Great Expectations:** the same assertions, written as expectations.

All three are Python and connect to the warehouse directly with a database credential. That
means adding a Python toolchain, and storing a Postgres password in GitHub. They would also
check the tables as the owner sees them, not as the public reads them through PostgREST and
row-level security. An RLS gap is exactly the failure that returns zero rows silently
(AGENTS.md).

## Decision

- **Checks:** `scripts/checks/contracts.ts` holds the checks as pure functions. They use the
  dbt / Soda vocabulary, and each has a severity: `error` fails the run, `warn` is reported
  only, as dbt's `severity: warn` does.
  - **collector_car_index and each segment:** `row_count > 0` and `not_null`; `unique` on
    the month (and segment); base month 2020-01 = 100; no month gaps; levels positive; only
    the latest month provisional; the latest month is the current one.
    - Warn on a monthly move over ±20%.
    - Segments must be one of the nine known keys, and all nine must be present.
    - The headline must equal the `Market` segment row for row.
  - **model_price_stats:**
    - `not_null`, and `unique(slug)`.
    - 60 monthly points.
    - Every non-null median is positive.
    - A model with a sale inside the window has at least one median.
    - `0 <= sales_12m <= sales_total`.
    - Plausible model years.
    - No sale dates in the future.
    - Warn on a `parent_slug` with no row.
  - **data_quality_funnel** (the `auctions` table, through its daily stage counts; the
    anon role's 3 s statement timeout rules out counting the table directly):
    - Results above zero, `unique(stage)`, and stages from the known list.
    - `is_priced` and the exclusion reason agree with the classifier.
    - Warn when sell-through leaves 60–90% (78.6% measured on 2026-12-11).
  - **data_freshness():** warn and error ages per source, from the published refresh
    schedule. The newest sale must be under 72 h old, and the hourly views under 24 h.
    (Amended 2026-12-15: it was 48 h, but the sale date is a calendar date read as its
    midnight and the morning ingest adds only yesterday's sales, so an on-time pipeline
    reached 55 h before each ingest. 72 h is the footer's rule, 2 days × 1.5, and fails
    from the midnight after one missed ingest. GitHub fires the 07:50 schedule up to 20 h late, which is
    when the 48 h limit tripped on 2026-12-15 and 2026-12-16.)
- **Runner:** `scripts/checks/data.ts` reads the views through the REST API with the anon
  key, paging past the 1000-row cap. It refuses a service-role key.
  - It prints every result and exits 1 on any error.
  - In Actions it adds annotations and a job summary table.
  - Locally: `npm run check:data`.
- **Schedule:** `.github/workflows/data-contracts.yml` runs it daily at 07:50 UTC, after
  the 07:25 and 07:40 refreshes. It also runs on demand, and on PRs that touch the checks.
  The workflow needs no secret and no `npm install`. A failed run is the alert: GitHub
  emails the owner.
- **Parameters:** the checks mirror the index base and segment list from
  `src/lib/collectorIndex.ts` and `src/lib/indexSegments.ts`, and the funnel stages from
  `src/lib/dataQuality.ts`. `contracts.test.ts` fails if
  they drift.

## Consequences

- A broken refresh or a bad migration now fails a named check within a day, with the
  offending rows in the job summary, and does not wait for a visitor to spot it.
- The checks run on the same contract the app reads, so they also catch grant and RLS
  regressions.
- The suite is code, not YAML: each new check is a few lines and a unit test, not a config
  entry. That is fine at a dozen checks. It would not scale to hundreds of tables, which is
  where dbt or Soda earn their setup.
- On its first run (2026-12-11) everything passed except one warning. Five variant pages
  point at a parent page that has no stock vehicle lots of its own (`mercedes-benz/300sl`,
  `volkswagen/military`), so the parent is not in the view.
- Freshness overlaps the watchdog on purpose. The watchdog restarts a late ingest within the
  hour. This check states the promise the site makes and fails loudly when it is broken.
- GitHub's scheduler is best effort ([ADR 0012](0012-ingest-watchdog-in-pg-cron.md)), so a
  skipped run is possible. A missing run raises no alarm, which is acceptable for a daily
  audit.

## Alternatives considered

- **dbt with dbt-postgres:** the standard, but it needs Python, a project scaffold and a
  database password in GitHub, and it checks tables, not the public API. Too much for about
  forty checks over four views.
- **Soda Core or Great Expectations:** the same objections. Soda Cloud is a paid service.
- **SQL assertions in pg_cron**, next to the watchdog: no new runtime. But the failures land
  in a table nobody is emailed about, and they bypass RLS and grants.
- **zod schemas in the app:** these validate shape only, at read time in the visitor's
  browser, which is too late.
- **Running the checks in the PR `check` job:** this would make CI depend on live data, so a
  stale refresh would block unrelated PRs. They run on their own schedule instead.
