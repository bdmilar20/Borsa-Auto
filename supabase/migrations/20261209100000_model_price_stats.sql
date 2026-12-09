-- Per-model market statistics for the dashboard, derived from BaT sales.
--
-- Aggregating ~278k auctions per page view is too slow for the anon role's
-- statement timeout, so this is materialized and refreshed hourly by pg_cron.
--
-- monthly_median holds 60 monthly points ending with the current month. Each
-- point is the median USD hammer price of sales in that month and the two
-- before it: single-month medians for most models rest on one or two sales and
-- swing wildly. Months with no sales in the window are null; the client
-- carries the last price forward and never invents a value.
--
-- Not to be confused with public.model_market_stats, the older taxonomy view
-- keyed on auctions.model_id, which the BaT ingest does not populate.

create materialized view public.model_price_stats as
with grid as (
  select g as idx,
         (date_trunc('month', current_date)::date - make_interval(months => 59 - g))::date as month_start
  from generate_series(0, 59) g
),
sales as (
  select bat_model_slug as slug, make, model, year, sold_date,
         sold_price_usd as price,
         date_trunc('month', sold_date)::date as sale_month
  from public.auctions
  where outcome = 'sold'
    and sold_price_usd > 0
    and bat_model_slug is not null
    and sold_date is not null
),
spread as (
  select s.slug, (s.sale_month + make_interval(months => o))::date as month_start, s.price
  from sales s
  cross join generate_series(0, 2) o
),
monthly as (
  select slug, month_start,
         round(percentile_cont(0.5) within group (order by price))::bigint as median
  from spread
  group by slug, month_start
),
models as (
  select slug,
         mode() within group (order by make) as make,
         mode() within group (order by model) as model,
         min(year)::int as year_min,
         max(year)::int as year_max,
         count(*)::int as sales_total,
         (count(*) filter (where sold_date > current_date - 365))::int as sales_12m,
         max(sold_date) as last_sale_date
  from sales
  group by slug
),
series as (
  select m.slug, array_agg(mo.median order by g.idx) as monthly_median
  from models m
  cross join grid g
  left join monthly mo on mo.slug = m.slug and mo.month_start = g.month_start
  group by m.slug
)
select m.slug, m.make, m.model, m.year_min, m.year_max,
       m.sales_total, m.sales_12m, m.last_sale_date,
       (select month_start from grid where idx = 0) as first_month,
       s.monthly_median
from models m
join series s using (slug);

create unique index model_price_stats_slug_idx on public.model_price_stats (slug);
create index model_price_stats_make_idx on public.model_price_stats (make);

comment on materialized view public.model_price_stats is
  'Per-model sales stats and 60-month rolling 3-month median USD price. Refreshed hourly.';

-- Per-model comps on the car page filter by slug and sort by date.
create index auctions_bat_model_slug_sold_date_idx
  on public.auctions (bat_model_slug, sold_date desc);

-- Same exposure as auctions, which anon can already read in full.
grant select on public.model_price_stats to anon, authenticated;

select cron.schedule(
  'refresh-model-price-stats',
  '7 * * * *',
  $$refresh materialized view concurrently public.model_price_stats$$
);
