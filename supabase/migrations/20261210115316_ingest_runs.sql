-- Ingest observability: one row per scheduled ingest run.
--
-- The GitHub Actions jobs (.github/workflows/ingest.yml, live-auctions.yml)
-- write a row at the end of every run, including failed ones, with the secret
-- key. The run history then outlives GitHub's 90-day log retention, and the
-- app can say when the data was last refreshed even on a day with no new
-- sales: data_freshness() used to judge the results ingest by the newest row
-- written, so a healthy run that found nothing new looked late.
--
-- Additive only: a new table and a redefinition of data_freshness() that keeps
-- its signature and rows.

create table public.ingest_runs (
  id bigint generated always as identity primary key,
  job text not null check (job in ('daily', 'live')),
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  -- succeeded: ran and the data is fresh. stale: ran, but the newest sale is
  -- older than the job's freshness limit. failed: threw before finishing.
  status text not null check (status in ('succeeded', 'stale', 'failed')),
  fetched integer,
  inserted integer,
  skipped integer,
  removed integer,
  latest_auction_date date,
  -- Not exposed to the API roles: an error message can name internals.
  error text,
  github_run_id bigint
);

create index ingest_runs_job_finished on public.ingest_runs (job, finished_at desc);

comment on table public.ingest_runs is
  'One row per scheduled ingest run (scripts/ingest/runlog.ts). Public read on counts and timestamps; error and github_run_id are service-role only.';

alter table public.ingest_runs enable row level security;

create policy "ingest runs are public" on public.ingest_runs
  for select to anon, authenticated using (true);

-- Column grants: counts and timestamps only. Clients must name columns;
-- select=* is refused for these roles.
revoke all on public.ingest_runs from anon, authenticated;
grant select (id, job, started_at, finished_at, status, fetched, inserted, skipped, removed, latest_auction_date)
  on public.ingest_runs to anon, authenticated;
grant select, insert on public.ingest_runs to service_role;

-- results_ingest now means "the daily ingest last succeeded", falling back to
-- the newest row written for history before this table existed.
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
  -- sold_date is a date, and a day's results land the next morning, so the
  -- newest sale is normally one to two days old.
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
          ('refresh-price-model', 'price_model', interval '1 day')
       ) as j(jobname, label, every)
  left join cron.job c on c.jobname = j.jobname
  union all
  select 'data_quality',
         (select to_timestamp(value::double precision) from public.data_quality_metrics where key = 'refreshed_at'),
         interval '1 day'
$$;

revoke execute on function public.data_freshness() from public;
grant execute on function public.data_freshness() to anon, authenticated, service_role;
