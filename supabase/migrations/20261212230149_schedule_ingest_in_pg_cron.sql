-- Schedule the BaT ingest jobs with pg_cron instead of GitHub Actions.
--
-- GitHub's scheduler is best effort and kept skipping runs: the hourly live
-- sync ran 10 times in five days and the 06:17 daily ingest usually needed a
-- manual start. pg_cron has run every refresh on time since launch, so it now
-- owns the schedule. It calls public.invoke_ingest(job), which POSTs to the
-- `ingest` Edge Function (supabase/functions/ingest/), which runs the same
-- scripts/ingest/ code the workflows run. The workflows keep their manual
-- trigger only. See docs/adr/0015-schedule-ingest-in-pg-cron.md.
--
-- The watchdog (ADR 0012) now restarts a stale job through the same function,
-- so it no longer needs a GitHub token; the token branch is removed.

-- A random shared secret the function checks on every call. It is created
-- here, lives only in Vault, and is never written to the repo or a log.
select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'ingest_secret',
  'Shared secret pg_cron sends to the ingest Edge Function (x-ingest-secret).'
)
where not exists (select 1 from vault.secrets where name = 'ingest_secret');

-- The Edge Function asks the database whether a presented secret is right,
-- so the secret never leaves Vault. Only the service role may ask.
create or replace function public.ingest_secret_matches(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
     where name = 'ingest_secret' and decrypted_secret = candidate
  );
$$;

revoke all on function public.ingest_secret_matches(text) from public, anon, authenticated;
grant execute on function public.ingest_secret_matches(text) to service_role;

-- Starts one run of the Edge Function and returns the pg_net request id. The
-- function answers 202 at once and finishes the job in the background.
create or replace function public.invoke_ingest(job text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  if job not in ('daily', 'live') then
    raise exception 'unknown ingest job: %', job;
  end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'ingest_secret';
  if secret is null then
    raise exception 'Vault secret ingest_secret is missing';
  end if;
  return net.http_post(
    url := 'https://djriaznvhxxpmguupaui.supabase.co/functions/v1/ingest',
    body := jsonb_build_object('job', job),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ingest-secret', secret),
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function public.invoke_ingest(text) from public, anon, authenticated;

-- Hourly live sync, at the minute the workflow used.
select cron.schedule('ingest-live', '7 * * * *', $$select public.invoke_ingest('live')$$);

-- Daily results ingest. Each call stops after about 100 seconds and the next
-- one carries on (listings already stored are skipped), so six calls five
-- minutes apart finish even a busy day before the 07:10 price-model refresh.
-- Once the day is done, a call finds nothing new and ends in seconds.
select cron.schedule('ingest-daily', '17,22,27,32,37,42 6 * * *', $$select public.invoke_ingest('daily')$$);

create or replace function public.ingest_watchdog()
returns void
language plpgsql
set search_path = ''
as $$
declare
  w record;
  alert_id bigint;
  alert_last_dispatch timestamptz;
  request_id bigint;
begin
  -- Guards against a manual call overlapping the cron run.
  if not pg_try_advisory_xact_lock(873902157) then return; end if;

  -- Record the function's answer to earlier restarts; pg_net keeps responses six hours.
  update public.ingest_alerts a
     set last_dispatch_status = r.status_code
    from net._http_response r
   where r.id = a.last_request_id
     and a.last_dispatch_status is null;

  for w in
    select j.job, j.max_age, j.retry_every, f.last_at
      from (values
              -- Same limit scripts/ingest/live.ts uses for an overdue daily run.
              ('daily', interval '36 hours', interval '6 hours', 'results_ingest'),
              -- Hourly job: late after two missed runs.
              ('live', interval '2 hours', interval '1 hour', 'live_sync')
           ) as j(job, max_age, retry_every, source)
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

    if alert_last_dispatch is not null and alert_last_dispatch > now() - w.retry_every then continue; end if;

    request_id := public.invoke_ingest(w.job);

    update public.ingest_alerts
       set dispatches = dispatches + 1, last_dispatch_at = now(),
           last_dispatch_status = null, last_request_id = request_id
     where id = alert_id;
  end loop;
end;
$$;

comment on column public.ingest_alerts.last_dispatch_status is
  'HTTP status of the last restart through the ingest Edge Function: 202 accepted, 403 secret mismatch, 5xx function error.';
