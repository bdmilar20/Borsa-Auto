-- The price model (04:25 UTC) and research briefs (04:40 UTC) refreshed before the
-- 06:17 UTC daily ingest, so both trailed the newest results by a day. Run them after
-- it, keeping their order and finishing before refresh-data-quality at 07:40.

select cron.alter_job(
  job_id   := (select jobid from cron.job where jobname = 'refresh-price-model'),
  schedule := '10 7 * * *'
);

select cron.alter_job(
  job_id   := (select jobid from cron.job where jobname = 'refresh-research'),
  schedule := '25 7 * * *'
);
