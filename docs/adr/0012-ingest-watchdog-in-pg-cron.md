# 0012. Watch the ingest jobs from pg_cron, not from GitHub

- Status: Accepted; the GitHub restart is superseded by [0015](0015-schedule-ingest-in-pg-cron.md)
- Date: 2026-12-10
- Governed code: `src/lib/dataQuality.ts`, `scripts/ingest/runlog.ts`, `src/pages/DataQuality.tsx`

## Context

The ingest jobs run on GitHub Actions schedules, and their freshness checks
(`scripts/ingest/runlog.ts`) run inside those jobs. A check inside a job cannot report that
the job never started. GitHub's scheduler is best effort. On 2026-12-10 it started the hourly
live sync once in about 24 hours, at 08:17, and never started the daily ingest on schedule.
GitHub also disables scheduled workflows in a public repository after 60 days without
commits, which would stop both jobs at once without any email.

The standard answer is a dead man's switch: an independent watcher that expects a heartbeat
and alarms when it stops (Healthchecks.io, Dead Man's Snitch, Better Stack heartbeats).
Healthchecks.io's free plan covers 20 checks. It needs an account and a ping URL in the
workflows, and it only alerts; it cannot restart anything. Supabase already runs pg_cron
and pg_net for this project, outside GitHub, at no extra cost.

## Decision

- `public.ingest_watchdog()` runs from pg_cron at :23 and :53. It reads `data_freshness()`
  and opens one row in `ingest_alerts` per overdue job: the results ingest after 36 h (the
  limit `live.ts` already uses) and the live sync after 2 h. The row is resolved when output
  arrives.
- If Vault holds a secret named `github_actions_token`, the watchdog also starts the overdue
  workflow with `POST /repos/bdmilar20/Borsa-Auto/actions/workflows/{file}/dispatches`. It
  starts the live sync at most hourly and the daily ingest at most every 6 h, and records
  GitHub's HTTP status on the alert. Without the token it only records the alert.
- `/data` lists the latest alerts under Freshness, and `data_freshness()` gains a
  `watchdog` row, so a stopped watchdog shows as Late like any other stage.
- `ingest_alerts` is publicly readable except for the pg_net request id. The function is
  executable by cron (postgres) only, because it reads Vault.

## Consequences

- With the token, the watchdog acts as a backup scheduler. Live data stays within about
  2.5 h even when GitHub skips every scheduled run, and a missed daily run is retried twice
  a day. Since the repository is public, Actions minutes are free.
- Without the token, a missed run is visible on `/data` but nobody is emailed. GitHub's
  failed-run email still covers jobs that start and fail.
- pg_net has no PUT, so the watchdog cannot call GitHub's re-enable endpoint. A workflow
  that GitHub disabled shows up as "Restart refused (HTTP 422)" on `/data`. Re-enable it
  under Actions in the repository.
- The token is a fine-grained PAT that expires. When it lapses, the status becomes 401 and
  `/data` says the restart was refused.

## Alternatives considered

- Healthchecks.io free plan: it is the norm for alerting and costs nothing, but it needs an
  account, a ping URL in both workflows and an email address, and it cannot restart a job.
  It is worth adding on top of this if an email alert is wanted.
- A GitHub Actions "keepalive" workflow: it runs on the same scheduler it is meant to watch.
- A Supabase Edge Function on a schedule: same pg_cron trigger, with more parts.
- Moving the jobs into the database: the scrapers are Node scripts, and pg_net cannot parse
  BaT's pages.
