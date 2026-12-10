-- Research briefs, part 2: scopes, make indexes, stats, top sales, price bands.
-- Part 1 (20261210120000_research_results.sql) holds the header and the filtered base.

set local work_mem = '64MB';

-- ---------------------------------------------------------------------------
-- 2. Scopes
-- ---------------------------------------------------------------------------

-- Segment membership repeats `index_segment_members` (max(make) per slug, tier
-- from the all-time median sold price) so a segment brief's models are exactly
-- the models behind that segment's index in `collector_index_segments`.
--
-- Makes: any make with 100+ sold results in the trailing twelve complete months
-- (46 makes on 2026-12-10). Below that a brief would be a handful of sales with
-- a headline on top.
create materialized view public.research_scope_members as
with per_slug as (
  select slug,
         max(make) as make,
         percentile_cont(0.5) within group (order by price) as median_all
  from public.research_results
  where outcome = 'sold'
  group by slug
),
bounds as (
  select (date_trunc('month', current_date) - interval '1 month')::date as last_month
),
make_volume as (
  select r.make, count(*) as n
  from public.research_results r, bounds b
  where r.outcome = 'sold'
    and r.sale_month >  (b.last_month - interval '12 months')::date
    and r.sale_month <= b.last_month
  group by r.make
)
select 'market'::text as kind, 'all'::text as key, slug from per_slug
union all
select 'segment',
       case when median_all >= 100000 then 'Blue Chip'
            when median_all >= 25000  then 'Core'
            else 'Attainable' end,
       slug
from per_slug
union all
select 'segment', c.country, p.slug
from per_slug p join public.index_make_country c on c.make = p.make
union all
select 'make', p.make, p.slug
from per_slug p join make_volume v on v.make = p.make
where v.n >= 100;

create unique index research_scope_members_pk on public.research_scope_members (kind, key, slug);
create index research_scope_members_slug_idx on public.research_scope_members (slug);

comment on materialized view public.research_scope_members is
  'Model slug to research scope: market/all, segment (as index_segment_members), make (100+ sales in the trailing 12 months).';

-- ---------------------------------------------------------------------------
-- 3. Make indexes
-- ---------------------------------------------------------------------------

-- The method of collector_index_segments, unchanged, with makes as segments
-- (see that migration and /methodology): chained, sales-weighted geometric mean
-- of per-model rolling three-month median relatives; 5 sales per window, 6
-- constituents per month or the level carries forward unpublished; 100 = Jan 2020.
--
-- Measured caveat (2026-12-10): in thin baskets the chain drifts. Volkswagen
-- (about 11 constituents a month) chained -30% over the year to November 2026
-- while its same-model annual comparison was -1% and its median was flat. The
-- client therefore shows a make's index only when every month of the last
-- twelve published with 15+ constituents (`isIndexReliable` in
-- src/lib/researchBrief.ts). Deep baskets still differ from a direct annual
-- comparison by a few points (Porsche -0.3% chained vs +6.6%), which is a
-- property of the shared method, not of this view.
create materialized view public.research_make_index as
with params as (
  select date '2020-01-01' as base_month,
         5                 as min_window_sales,
         6                 as min_constituents,
         0.5::float8       as min_relative,
         2.0::float8       as max_relative
),
members as (
  select key as make, slug from public.research_scope_members where kind = 'make'
),
sales as (
  select r.slug, r.price, r.sale_month
  from public.research_results r join members m on m.slug = r.slug
  where r.outcome = 'sold' and r.sale_month >= date '2018-12-01'
),
makes as (select distinct make from members),
months as (
  select g::date as month_start
  from params p,
       generate_series(p.base_month, date_trunc('month', current_date), interval '1 month') g
),
cells as (
  select s.slug,
         (s.sale_month + make_interval(months => o))::date as month_start,
         percentile_cont(0.5) within group (order by s.price) as median,
         count(*)::int as n
  from sales s
  cross join generate_series(0, 2) o
  where s.sale_month >= date '2019-10-01'
  group by 1, 2
),
monthly_counts as (
  select slug, sale_month, count(*)::int as n
  from sales
  group by 1, 2
),
pairs as (
  select m.month_start, c.slug, c.median / p.median as relative, c.n as window_sales
  from months m
  cross join params pr
  join cells c on c.month_start = m.month_start
  join cells p on p.slug = c.slug
              and p.month_start = (m.month_start - interval '1 month')::date
  where m.month_start > pr.base_month
    and c.n >= pr.min_window_sales
    and p.n >= pr.min_window_sales
    and c.median / p.median between pr.min_relative and pr.max_relative
),
weighted as (
  select pa.month_start, pa.slug, pa.relative, pa.window_sales, sum(mc.n)::float8 as weight
  from pairs pa
  join monthly_counts mc on mc.slug = pa.slug
                        and mc.sale_month >= (pa.month_start - interval '12 months')::date
                        and mc.sale_month <  pa.month_start
  group by 1, 2, 3, 4
),
links as (
  select me.make,
         w.month_start,
         count(*)::int as constituents,
         sum(w.window_sales)::int as window_sales,
         exp(sum(w.weight * ln(w.relative)) / sum(w.weight)) as link
  from weighted w
  join members me on me.slug = w.slug
  group by 1, 2
),
chained as (
  select mk.make,
         m.month_start,
         coalesce(l.constituents, 0) as constituents,
         coalesce(l.window_sales, 0) as window_sales,
         case when coalesce(l.constituents, 0) >= pr.min_constituents then l.link else 1 end as link,
         coalesce(l.constituents, 0) >= pr.min_constituents or m.month_start = pr.base_month as published
  from makes mk
  cross join months m
  cross join params pr
  left join links l on l.make = mk.make and l.month_start = m.month_start
)
select make,
       month_start,
       round((100 * exp(sum(ln(link)) over (partition by make order by month_start)))::numeric, 2) as level,
       constituents,
       window_sales,
       published,
       month_start = date_trunc('month', current_date)::date as provisional
from chained;

create unique index research_make_index_pk on public.research_make_index (make, month_start);

comment on materialized view public.research_make_index is
  'Per-make Borsa index: the collector_index_segments method with each make as a segment. '
  '100 = January 2020; 6 constituents a month or the level carries forward (published = false).';

-- ---------------------------------------------------------------------------
-- 4. Stats, top sales, price bands
-- ---------------------------------------------------------------------------

-- Each result falls in exactly one month and at most one of ttm / prior_ttm, so
-- both are plain GROUP BYs over the same scoped rows: no range join that would
-- multiply rows (and temp files) by the number of periods.
create materialized view public.research_stats as
with bounds as (
  select (date_trunc('month', current_date) - interval '1 month')::date as last_month
),
scoped as (
  select sc.kind, sc.key, r.slug, r.outcome, r.price, r.sale_month,
         case
           when r.sale_month between (b.last_month - interval '11 months')::date and b.last_month then 'ttm'
           when r.sale_month between (b.last_month - interval '23 months')::date
                                 and (b.last_month - interval '12 months')::date then 'prior_ttm'
         end as span
  from public.research_results r
  join public.research_scope_members sc on sc.slug = r.slug
  cross join bounds b
  where r.sale_month >= date '2020-01-01'
),
monthly as (
  select 'month'::text as period, sale_month as period_start, sale_month as period_end, kind, key,
         count(*) filter (where outcome = 'sold')::int   as sold,
         count(*) filter (where outcome = 'bid_to')::int as bid_to,
         round(percentile_cont(0.5) within group (order by price) filter (where outcome = 'sold'))::bigint as median_price,
         round(sum(price) filter (where outcome = 'sold'))::bigint as sold_usd,
         count(distinct slug) filter (where outcome = 'sold')::int as models
  from scoped
  group by sale_month, kind, key
),
spans as (
  select s.span as period,
         case when s.span = 'ttm' then (b.last_month - interval '11 months')::date
              else (b.last_month - interval '23 months')::date end as period_start,
         case when s.span = 'ttm' then b.last_month
              else (b.last_month - interval '12 months')::date end as period_end,
         s.kind, s.key,
         count(*) filter (where s.outcome = 'sold')::int   as sold,
         count(*) filter (where s.outcome = 'bid_to')::int as bid_to,
         round(percentile_cont(0.5) within group (order by s.price) filter (where s.outcome = 'sold'))::bigint as median_price,
         round(sum(s.price) filter (where s.outcome = 'sold'))::bigint as sold_usd,
         count(distinct s.slug) filter (where s.outcome = 'sold')::int as models
  from scoped s cross join bounds b
  where s.span is not null
  group by s.span, b.last_month, s.kind, s.key
)
select * from monthly
union all
select * from spans;

create unique index research_stats_pk on public.research_stats (period, period_start, kind, key);
create index research_stats_scope_idx on public.research_stats (kind, key);

comment on materialized view public.research_stats is
  'Per research scope and period (month since 2020-01, ttm = twelve complete months to last month, prior_ttm = the twelve before): '
  'sold and reserve-not-met counts, median sold price, sold dollars, models sold.';

create materialized view public.research_top_sales as
with bounds as (
  select (date_trunc('month', current_date) - interval '1 month')::date as last_month
),
ttm as (
  select 'ttm'::text as period, (b.last_month - interval '11 months')::date as period_start,
         sc.kind, sc.key, r.id, r.price,
         row_number() over (partition by sc.kind, sc.key order by r.price desc, r.id) as rank
  from public.research_results r
  join public.research_scope_members sc on sc.slug = r.slug
  cross join bounds b
  where r.outcome = 'sold'
    and r.sale_month between (b.last_month - interval '11 months')::date and b.last_month
),
monthly as (
  select 'month'::text as period, r.sale_month as period_start,
         'market'::text as kind, 'all'::text as key, r.id, r.price,
         row_number() over (partition by r.sale_month order by r.price desc, r.id) as rank
  from public.research_results r
  where r.outcome = 'sold' and r.sale_month >= date '2020-01-01'
),
top as (
  select * from ttm where rank <= 10
  union all
  select * from monthly where rank <= 10
)
select t.period, t.period_start, t.kind, t.key, t.rank::int as rank,
       t.id, a.model_slug as slug, a.model_make as make, a.model_name as model, a.year,
       a.title, a.url, round(t.price)::bigint as price, a.sold_date
from top t
join public.auctions a on a.id = t.id;

create unique index research_top_sales_pk on public.research_top_sales (period, period_start, kind, key, rank);

comment on materialized view public.research_top_sales is
  'Ten highest stock sales per research scope over the trailing twelve complete months, and per calendar month for the market scope.';

-- Bands are fixed so two briefs, or two months, compare bar for bar.
create materialized view public.research_price_bands as
with bounds as (
  select (date_trunc('month', current_date) - interval '1 month')::date as last_month
),
banded as (
  select r.slug, r.sale_month,
         width_bucket(r.price, array[10000, 25000, 50000, 100000, 250000, 500000, 1000000]::float8[]) as band
  from public.research_results r
  where r.outcome = 'sold' and r.sale_month >= date '2020-01-01'
)
select 'ttm'::text as period, (b.last_month - interval '11 months')::date as period_start,
       sc.kind, sc.key, x.band, count(*)::int as sold
from banded x
join public.research_scope_members sc on sc.slug = x.slug
cross join bounds b
where x.sale_month between (b.last_month - interval '11 months')::date and b.last_month
group by 2, 3, 4, 5
union all
select 'month', x.sale_month, 'market', 'all', x.band, count(*)::int
from banded x
group by 2, 5;

create unique index research_price_bands_pk on public.research_price_bands (period, period_start, kind, key, band);

comment on materialized view public.research_price_bands is
  'Sold count per fixed price band (0: <$10k, 1: 10-25k, 2: 25-50k, 3: 50-100k, 4: 100-250k, 5: 250-500k, 6: 500k-1M, 7: $1M+) '
  'per research scope over the trailing twelve complete months, and per calendar month for the market scope.';

-- Materialized views have no RLS; exposure is the grant. New relations get
-- Supabase's default all-privilege grants, so revoke first and grant read only.
-- These hold aggregates and public auction results.
revoke all on public.research_scope_members from anon, authenticated;
revoke all on public.research_make_index    from anon, authenticated;
revoke all on public.research_stats         from anon, authenticated;
revoke all on public.research_top_sales     from anon, authenticated;
revoke all on public.research_price_bands   from anon, authenticated;
grant select on public.research_scope_members to anon, authenticated;
grant select on public.research_make_index    to anon, authenticated;
grant select on public.research_stats         to anon, authenticated;
grant select on public.research_top_sales     to anon, authenticated;
grant select on public.research_price_bands   to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Refresh
-- ---------------------------------------------------------------------------

-- Measured 2026-12-10: a full run finishes inside the MCP's two-minute limit,
-- most of it the base's regex filters.
create or replace function public.refresh_research()
returns void
language plpgsql
security definer
set search_path = ''
set work_mem = '64MB'
as $$
begin
  -- No client reads the base, so a plain refresh: no diff pass, less temp space.
  refresh materialized view public.research_results;
  refresh materialized view concurrently public.research_scope_members;
  refresh materialized view concurrently public.research_make_index;
  refresh materialized view concurrently public.research_stats;
  refresh materialized view concurrently public.research_top_sales;
  refresh materialized view concurrently public.research_price_bands;
end;
$$;

revoke execute on function public.refresh_research() from public, anon, authenticated;

select cron.schedule('refresh-research', '40 4 * * *', $$select public.refresh_research()$$);
