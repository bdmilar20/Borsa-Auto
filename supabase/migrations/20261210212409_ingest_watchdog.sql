-- Ingest watchdog: a dead man's switch for the GitHub Actions ingest jobs.
--
-- The freshness checks in scripts/ingest/ run inside the jobs, so they cannot
-- notice a job that never starts. GitHub's scheduler is best effort: on
-- 2026-12-10 it fired the hourly live sync once in 24 hours and skipped the
-- daily ingest, and it disables scheduled workflows in a public repo after 60
-- days without commits. pg_cron runs inside the database and is not subject to
-- either, so the check lives here.
--
-- Every 30 minutes public.ingest_watchdog() reads data_freshness(). A job whose
-- output is older than its limit gets one open row in ingest_alerts, which the
-- /data page shows; the row is resolved when output arrives. If a GitHub token
-- named github_actions_token exists in Vault, the watchdog also starts the
-- stale job through workflow_dispatch, at most once per retry interval, so it
-- doubles as a backup scheduler. Without the token it only records the alert.
-- See docs/adr/0012-ingest-watchdog-in-pg-cron.md.
--
-- Additive only: a new table, a new function, a new cron job, and a
-- redefinition of data_freshness() that keeps its signature and adds one row.

create table public.ingest_alerts (
  id bigint generated always as identity primary key,
  job text not null check (job in ('daily', 'live')),
  opened_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  resolved_at timestamptz,
  -- The job's last output as of checked_at; null if it has never produced any.
  last_output_at timestamptz,
  dispatches integer not null default 0,
  last_dispatch_at timestamptz,
  -- GitHub's HTTP status for the last dispatch: 204 accepted, 401/403 token
  -- problem, 404 wrong path or no access, 422 workflow disabled or no trigger.
  last_dispatch_status integer,
  last_request_id bigint
);

create unique index ingest_alerts_one_open on public.ingest_alerts (job) where resolved_at is null;
create index ingest_alerts_opened on public.ingest_alerts (opened_at desc);

comment on table public.ingest_alerts is
  'One row per period a scheduled ingest job was overdue, written by public.ingest_watchdog() (pg_cron). Public read except the pg_net request id.';

alter table public.ingest_alerts enable row level security;

create policy "ingest alerts are public" on public.ingest_alerts
  for select to anon, authenticated using (true);

revoke all on public.ingest_alerts from anon, authenticated;
grant select (id, job, opened_at, checked_at, resolved_at, last_output_at, dispatches, last_dispatch_at, last_dispatch_status)
  on public.ingest_alerts to anon, authenticated;

create or replace function public.ingest_watchdog()
returns void
language plpgsql
set search_path = ''
as $$
declare
  token text;
  w record;
  alert_id bigint;
  alert_last_dispatch timestamptz;
  request_id bigint;
begin
  -- Guards against a manual call overlapping the cron run.
  if not pg_try_advisory_xact_lock(873902157) then return; end if;

  -- Record GitHub's answer to earlier dispatches; pg_net keeps responses six hours.
  update public.ingest_alerts a
     set last_dispatch_status = r.status_code
    from net._http_response r
   where r.id = a.last_request_id
     and a.last_dispatch_status is null;

  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_actions_token';

  for w in
    select j.job, j.workflow, j.max_age, j.retry_every, f.last_at
      from (values
              -- Same limit scripts/ingest/live.ts uses for an overdue daily run.
              ('daily', 'ingest.yml', interval '36 hours', interval '6 hours', 'results_ingest'),
              -- Hourly job: late after two missed runs.
              ('live', 'live-auctions.yml', interval '2 hours', interval '1 hour', 'live_sync')
           ) as j(job, workflow, max_age, retry_every, source)
      left join public.data_freshness() f on f.source = j.source
  loop
    if w.last_at is not null and w.last_at > now() - w.max_age then
      update public.ingest_alerts
         set resolved_at = now(), checked_at = now(), last_output_at = w.last_at
       where job = w.job and resolved_at is null;
      continue;
    end if;

    insert into public.ingest_alerts (job, last_output_at)
    values (w.job, w.last_at)
    on conflict (job) where resolved_at is null
    do update set checked_at = now(), last_output_at = excluded.last_output_at
    returning id, last_dispatch_at into alert_id, alert_last_dispatch;

    if token is null then continue; end if;
    if alert_last_dispatch is not null and alert_last_dispatch > now() - w.retry_every then continue; end if;

    request_id := net.http_post(
      url := 'https://api.github.com/repos/bdmilar20/Borsa-Auto/actions/workflows/' || w.workflow || '/dispatches',
      body := jsonb_build_object('ref', 'main'),
      headers := jsonb_build_object(
        'Accept', 'application/vnd.github+json',
        'Authorization', 'Bearer ' || token,
        'X-GitHub-Api-Version', '2022-11-28',
        'User-Agent', 'borsa-auto-ingest-watchdog',
        'Content-Type', 'application/json'),
      timeout_milliseconds := 10000
    );

    update public.ingest_alerts
       set dispatches = dispatches + 1, last_dispatch_at = now(),
           last_dispatch_status = null, last_request_id = request_id
     where id = alert_id;
  end loop;
end;
$$;

comment on function public.ingest_watchdog() is
  'Dead man''s switch for the ingest jobs, run by pg_cron every 30 minutes. Opens and resolves ingest_alerts rows; dispatches the stale workflow when Vault holds github_actions_token.';

-- Reads Vault and makes outbound requests: cron (postgres) only.
revoke all on function public.ingest_watchdog() from public, anon, authenticated;

select cron.schedule('ingest-watchdog', '23,53 * * * *', 'select public.ingest_watchdog()');

-- data_freshness() gains a row for the watchdog itself, so a stopped watchdog
-- shows on /data like any other stage. Everything else is unchanged.
create or replace function public.data_freshness()
returns table (source text, last_at timestamptz, expected_every interval)
language sql
stable
security definer
set search_path = ''
as $$
  select 'results_ingest',
         greatest(
           (select r.finished_at from public.ingest_runs r
             where r.job = 'daily' and r.status = 'succeeded'
             order by r.finished_at desc limit 1),
           (select created_at from public.auctions order by id desc limit 1)),
         interval '1 day'
  union all
  select 'latest_result', (select max(sold_date)::timestamptz from public.auctions), interval '2 days'
  union all
  select 'live_sync', (select max(fetched_at) from public.live_auctions), interval '1 hour'
  union all
  select j.label,
         (select d.end_time from cron.job_run_details d
           where d.jobid = c.jobid and d.status = 'succeeded'
           order by d.runid desc limit 1),
         j.every
  from (values
          ('refresh-model-price-stats', 'model_prices', interval '1 hour'),
          ('refresh-collector-index-segments', 'index', interval '1 hour'),
          ('refresh-price-model', 'price_model', interval '1 day'),
          ('ingest-watchdog', 'watchdog', interval '30 minutes')
       ) as j(jobname, label, every)
  left join cron.job c on c.jobname = j.jobname
  union all
  select 'data_quality',
         (select to_timestamp(value::double precision) from public.data_quality_metrics where key = 'refreshed_at'),
         interval '1 day'
$$;
