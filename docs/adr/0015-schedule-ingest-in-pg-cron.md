# 0015. Schedule the ingest jobs from pg_cron through an Edge Function

- Status: Accepted
- Date: 2026-12-12
- Governed code: `supabase/functions/ingest/index.ts`

## Context

The daily results ingest and the hourly live sync ran on GitHub Actions' `schedule`
trigger. GitHub documents that trigger as best effort, and here it mostly did not fire: the
live sync ran 10 times in the five days to 2026-12-12 against 120 slots, and the 06:17
daily ingest usually needed a manual start. Live auction data went hours stale several
times a day.

[ADR 0012](0012-ingest-watchdog-in-pg-cron.md) added a pg_cron watchdog that could restart
a missed run through `workflow_dispatch`, but only with a GitHub personal access token
stored in Vault. That is a long-lived credential with write access to Actions, it expires,
and nobody had created it, so the watchdog only recorded alerts.

Meanwhile pg_cron had run every hourly and daily refresh on time since launch. A one-off
probe from a Supabase Edge Function fetched BaT's auctions page (2 MB, HTTP 200) in 81 ms,
so the jobs can run inside Supabase.

## Decision

pg_cron owns the ingest schedule. Jobs `ingest-live` (`7 * * * *`) and `ingest-daily`
(`17,22,27,32,37,42 6 * * *`) call `public.invoke_ingest(job)`, which POSTs `{"job": ...}`
through pg_net to the `ingest` Edge Function (`supabase/functions/ingest/`). The function
imports `runLive` and `runDaily` from `scripts/ingest/`, the same code the workflows run,
answers 202 and finishes the job in the background.

- **Authentication.** The function is deployed with `verify_jwt` off and checks an
  `x-ingest-secret` header against Vault secret `ingest_secret` through
  `public.ingest_secret_matches()`, which only the service role may call. The migration
  generates the secret with `gen_random_bytes`, so it never appears in the repo, a log or a
  person's clipboard. It fails closed.
- **Time budget.** Edge Functions on the free plan stop after 150 s of wall clock; the
  daily ingest took 3 to 5.5 minutes in one go. A function run stops looking up listings
  after 100 s, stores what it has and notes how many are left. Listings already stored are
  skipped, so the six morning calls, five minutes apart, finish a busy day before the 07:10
  refreshes. A call with nothing left ends in seconds.
- **Watchdog.** `ingest_watchdog()` restarts an overdue job through `invoke_ingest` rather
  than GitHub, at the same limits (live 2 h, daily 36 h). The GitHub token branch is gone.
- **Workflows** `ingest.yml` and `live-auctions.yml` keep `workflow_dispatch` only, for a
  hand-started run or a longer look-back.

## Consequences

- Scheduling no longer depends on GitHub, and no personal credential is needed.
- Ingest now runs in two runtimes, Node (workflows, local) and the Supabase Edge Runtime
  (Deno). The scripts already used only web-standard `fetch` and a few `node:` modules that
  Deno supports, so they run unchanged; a script that adds a Node-only API would break the
  function.
- Run logs move from the Actions job summary to the Edge Function logs. `ingest_runs` is
  unchanged and stays the record; `github_run_id` is null for scheduled runs.
- A daily run can be recorded as several `ingest_runs` rows, one per call, the earlier ones
  noting what was left.
- The function URL is hard-coded in `invoke_ingest`, as the GitHub URL was in the watchdog.

## Alternatives considered

- **Keep GitHub and add the token (ADR 0012's plan).** Still a best-effort scheduler, with a
  credential to create, store and rotate.
- **Vercel Cron.** The Hobby plan allows only daily jobs, so it cannot run the hourly sync.
- **An external pinger such as cron-job.org.** Another account and service to trust, and it
  would still need a credential to start anything.
- **Parse BaT in SQL with pg_net.** Possible for the live page, but it would duplicate the
  tested TypeScript parser in PL/pgSQL.
