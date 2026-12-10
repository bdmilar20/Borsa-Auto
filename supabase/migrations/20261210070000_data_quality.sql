-- Data quality: the numbers behind the public /data page.
--
-- Every sale BaT has ever reported is classified into exactly one stage of the
-- path from "ingested" to "in the index", so the stages partition the table and
-- sum back to the row count. The page shows that funnel, coverage by year and
-- make, how sales map to models, how outliers are handled, two self-checks, and
-- how fresh each part of the pipeline is.
--
-- Additive only: one function that explains an existing predicate, one
-- materialized view, four read-only views over it, a freshness function, and a
-- daily refresh job. Nothing that prices or indexes a sale is changed.
--
-- Cost. Classifying needs the title regexes on every row (~30-60 s on this
-- instance), so it is materialized and refreshed daily after the results ingest.
-- The page reads small aggregates: the cells view is ~10k rows. Freshness is
-- live but uses only index lookups.

-- ---------------------------------------------------------------------------
-- 1. Why a sale is not comparable
-- ---------------------------------------------------------------------------

-- is_comparable_sale answers yes/no. This returns the reason it says no, using
-- the same patterns in the same groups; the first group that matches wins.
-- data_quality_metrics counts rows where the two disagree ('check:reason_agrees'),
-- so a pattern edited in one place and not the other shows up on the page.
create or replace function public.comparable_exclusion_reason(title text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when t ~* '\m(replicas?|re-?creations?|clones?|kit car|continuation)\M'
      or (t ~* '\mtribute\M' and t !~* '\mmazda tribute\M')
      then 'replica'
    when (t ~* '\mproject\M' and t !~* '\mproject ?[0-9]')
      or t ~* '\m(non-running|non-runner|roller|rolling chassis|parts car|barn find)\M'
      then 'project'
    when t ~* '\m(modified|restomod|resto-mod|widebody|wide-body|outlaw|backdate|backdated|reimagined|customized|hot rod|street rod|rat rod|lowrider|pro-touring|conversion)\M'
      or t ~* '\m[a-z0-9.]+-(style|swapped)\M'
      or t ~* '\m[a-z0-9.]+-powered\M.*\m(18|19|20)[0-9]{2}\M'
      then 'modified'
    when t ~* '\m(race car|racecar|track car|rally car|drag car)\M'
      then 'race'
  end
  from (select coalesce(title, '') as t) s
$$;

comment on function public.comparable_exclusion_reason(text) is
  'Why is_comparable_sale(title) is false: replica, project, modified or race; null when comparable. Keep the patterns in step with is_comparable_sale.';

-- ---------------------------------------------------------------------------
-- 2. Classified cells
-- ---------------------------------------------------------------------------

-- One row per (stage, sale year, make, rule-matched). Stages, in order:
--   reserve_not_met   high bid, not a price
--   no_result         no outcome or no date (should be zero)
--   non_usd           sold in another currency; no exchange rate is guessed
--   unmapped          no model page
--   not_vehicle       parts, signs, trailers, kids' rides, look-alikes
--   replica | project | modified | race   real cars, not stock examples
--   priced_other      priced, but not a collector car (motorcycles, boats)
--   index             priced and in the index base
-- 'priced_other' + 'index' is exactly clean_sales; 'index' is index_sales.
create materialized view public.data_quality_cells as
with classified as (
  select
    case
      when a.outcome = 'bid_to' then 'reserve_not_met'
      when a.outcome is distinct from 'sold' or a.sold_date is null then 'no_result'
      when coalesce(a.sold_price_usd, 0) <= 0 then 'non_usd'
      when a.model_slug is null then 'unmapped'
      when not public.is_vehicle_lot(a.title, a.bat_model_slug) then 'not_vehicle'
      else coalesce(
        public.comparable_exclusion_reason(a.title),
        case when public.is_collector_car(a.model_make, a.model) then 'index' else 'priced_other' end)
    end as stage,
    extract(year from a.sold_date)::int as sale_year,
    coalesce(a.model_make, a.make, 'Unknown') as make,
    a.model_slug is distinct from a.bat_model_slug as rule_matched,
    a.currency,
    a.is_priced,
    a.title
  from public.auctions a
)
select
  stage,
  sale_year,
  make,
  rule_matched,
  case when stage = 'non_usd' then currency end as currency,
  count(*)::bigint as n,
  -- Self-check 1: the stored is_priced flag (set by trigger at ingest, read by
  -- the car page) agrees with the predicates, for every sale that reached them.
  count(*) filter (
    where stage in ('not_vehicle', 'replica', 'project', 'modified', 'race', 'priced_other', 'index')
      and is_priced is distinct from (stage in ('priced_other', 'index'))
  )::bigint as priced_flag_disagrees,
  -- Self-check 2: the reason function agrees with is_comparable_sale.
  count(*) filter (
    where stage in ('replica', 'project', 'modified', 'race', 'priced_other', 'index')
      and public.is_comparable_sale(title) is distinct from (stage in ('priced_other', 'index'))
  )::bigint as reason_disagrees
from classified
group by 1, 2, 3, 4, 5;

create unique index data_quality_cells_key
  on public.data_quality_cells (stage, sale_year, make, rule_matched, currency) nulls not distinct;

-- ---------------------------------------------------------------------------
-- 3. Outlier handling and refresh time
-- ---------------------------------------------------------------------------

-- How often the index's guards fire, measured with the index's own rules
-- (rolling three-month windows, 5+ sales in both, relatives kept in 0.5-2).
create materialized view public.data_quality_metrics as
with cells as (
  select s.slug,
         (s.sale_month + make_interval(months => o.o))::date as month_start,
         percentile_cont(0.5) within group (order by s.price) as median,
         count(*) as n
  from public.index_sales s
  cross join generate_series(0, 2) o(o)
  group by 1, 2
),
pairs as (
  select c.n >= 5 and p.n >= 5 as eligible,
         c.median / nullif(p.median, 0) as relative
  from cells c
  join cells p on p.slug = c.slug and p.month_start = (c.month_start - interval '1 month')::date
  where c.month_start > date '2020-01-01'
    and c.month_start <= date_trunc('month', current_date)::date
),
market as (
  select count(*) filter (where not published) as unpublished,
         count(*) as months,
         max(max_weight_share) as max_weight_share
  from public.collector_index_segments
  where segment = 'Market'
)
select 'outlier:links_thin' as key, count(*) filter (where not eligible)::numeric as value from pairs
union all
select 'outlier:links_eligible', count(*) filter (where eligible)::numeric from pairs
union all
select 'outlier:links_dropped', count(*) filter (where eligible and (relative < 0.5 or relative > 2))::numeric from pairs
union all
select 'index:months', months::numeric from market
union all
select 'index:unpublished_months', unpublished::numeric from market
union all
select 'index:max_weight_share', round(max_weight_share::numeric, 4) from market
union all
select 'mapping:rules', count(*)::numeric from public.model_slug_rules
union all
select 'mapping:models', count(*)::numeric from public.model_price_stats
union all
select 'mapping:variant_models', count(*) filter (where parent_slug is not null and parent_slug <> slug)::numeric
  from public.model_price_stats
union all
select 'refreshed_at', extract(epoch from now())::numeric;

create unique index data_quality_metrics_key on public.data_quality_metrics (key);

-- ---------------------------------------------------------------------------
-- 4. Read-only views for the page
-- ---------------------------------------------------------------------------

create view public.data_quality_funnel with (security_invoker = true) as
select stage,
       sum(n)::bigint as n,
       sum(priced_flag_disagrees)::bigint as priced_flag_disagrees,
       sum(reason_disagrees)::bigint as reason_disagrees
from public.data_quality_cells
group by stage;

create view public.data_quality_by_year with (security_invoker = true) as
select sale_year,
       sum(n)::bigint as results,
       sum(n) filter (where stage <> 'reserve_not_met')::bigint as sold,
       sum(n) filter (where stage in ('priced_other', 'index'))::bigint as priced,
       sum(n) filter (where stage = 'index')::bigint as indexed
from public.data_quality_cells
where sale_year is not null
group by sale_year;

create view public.data_quality_by_make with (security_invoker = true) as
select make,
       sum(n)::bigint as results,
       sum(n) filter (where stage <> 'reserve_not_met')::bigint as sold,
       sum(n) filter (where stage in ('priced_other', 'index'))::bigint as priced,
       sum(n) filter (where stage in ('priced_other', 'index') and rule_matched)::bigint as rule_matched,
       min(sale_year) as first_year,
       max(sale_year) as last_year
from public.data_quality_cells
group by make;

-- Currencies of sold results that are not priced (no FX is guessed).
create view public.data_quality_currencies with (security_invoker = true) as
select currency, sum(n)::bigint as n
from public.data_quality_cells
where stage = 'non_usd'
group by currency;

-- ---------------------------------------------------------------------------
-- 5. Freshness, live
-- ---------------------------------------------------------------------------

-- When each part of the pipeline last produced output, and how often it is
-- meant to (the page flags a source as late after 1.5x its interval, the way
-- dbt's freshness warn_after works). SECURITY DEFINER only to read cron's run
-- history, which the API roles cannot see; it returns timestamps and nothing
-- else. Index-only: max(id) for the newest ingested row, runid order for cron.
create or replace function public.data_freshness()
returns table (source text, last_at timestamptz, expected_every interval)
language sql
stable
security definer
set search_path = ''
as $$
  select 'results_ingest', (select created_at from public.auctions order by id desc limit 1), interval '1 day'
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
  -- The data quality views record their own refresh time, so a manual refresh
  -- counts too.
  select 'data_quality',
         (select to_timestamp(value::double precision) from public.data_quality_metrics where key = 'refreshed_at'),
         interval '1 day'
$$;

-- ---------------------------------------------------------------------------
-- 6. Refresh and grants
-- ---------------------------------------------------------------------------

create or replace function public.refresh_data_quality()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '64MB'
as $$
begin
  refresh materialized view concurrently public.data_quality_cells;
  refresh materialized view concurrently public.data_quality_metrics;
end;
$$;

-- Daily, after the 06:17 UTC results ingest.
select cron.schedule('refresh-data-quality', '40 7 * * *', 'select public.refresh_data_quality()');

revoke all on public.data_quality_cells, public.data_quality_metrics from anon, authenticated;
grant select on public.data_quality_cells, public.data_quality_metrics to anon, authenticated;

revoke all on public.data_quality_funnel, public.data_quality_by_year,
              public.data_quality_by_make, public.data_quality_currencies
  from anon, authenticated;
grant select on public.data_quality_funnel, public.data_quality_by_year,
                public.data_quality_by_make, public.data_quality_currencies
  to anon, authenticated;

revoke execute on function public.refresh_data_quality() from public, anon, authenticated;
revoke execute on function public.data_freshness() from public;
grant execute on function public.data_freshness() to anon, authenticated;
grant execute on function public.comparable_exclusion_reason(text) to anon, authenticated;
