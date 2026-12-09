-- Borsa Collector Car Index: one headline price index from Bring a Trailer sales.
--
-- Method (the public write-up is at /methodology; keep the two in step):
--
--   1. Prices. Sold auctions only (outcome = 'sold', sold_price_usd > 0).
--      Reserve-not-met results ('bid_to') are high bids, not prices, and are excluded.
--   2. Model cells. For each BaT model slug and month t, the median USD hammer
--      price of sales in t and the two months before it (the same rolling
--      three-month window as model_price_stats), with its sale count n.
--   3. Links. A model contributes to month t when its windows ending at t and
--      at t-1 each hold at least min_window_sales sales. Its price relative is
--      median(t) / median(t-1). Relatives outside [min_relative, max_relative]
--      are dropped as data errors or extreme mix shifts.
--   4. Weights. Each contributing model is weighted by its sold count in the
--      twelve months before t (t-12 .. t-1), so weights are fixed before the
--      month being measured and liquid models count for more.
--   5. Aggregation. The month's link is the weighted geometric mean of the
--      relatives. If fewer than min_constituents models contribute, the link is
--      1 (the level carries forward) and the month is reported with its
--      constituent count so the gap is visible.
--   6. Chaining. Level(base_month) = 100; Level(t) = Level(t-1) * link(t).
--
-- The basket is re-formed every month from whatever clears the thresholds, so
-- nothing here depends on how many rows are loaded today. The current month is
-- marked provisional: its window is still filling.

create materialized view public.collector_car_index as
with params as (
  select date '2020-01-01' as base_month,
         5                 as min_window_sales,
         10                as min_constituents,
         0.5::float8       as min_relative,
         2.0::float8       as max_relative
),
months as (
  select g::date as month_start
  from params p,
       generate_series(p.base_month, date_trunc('month', current_date), interval '1 month') g
),
sales as (
  select bat_model_slug as slug,
         sold_price_usd::float8 as price,
         date_trunc('month', sold_date)::date as sale_month
  from public.auctions
  where outcome = 'sold'
    and sold_price_usd > 0
    and bat_model_slug is not null
    and sold_date is not null
),
cells as (
  select s.slug,
         (s.sale_month + make_interval(months => o))::date as month_start,
         percentile_cont(0.5) within group (order by s.price) as median,
         count(*)::int as n
  from sales s
  cross join generate_series(0, 2) o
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
  select w.month_start,
         count(*)::int as constituents,
         sum(w.window_sales)::int as window_sales,
         max(w.weight) / sum(w.weight) as max_weight_share,
         exp(sum(w.weight * ln(w.relative)) / sum(w.weight)) as link
  from weighted w
  cross join params pr
  where w.relative between pr.min_relative and pr.max_relative
  group by 1
),
chained as (
  select m.month_start,
         coalesce(l.constituents, 0) as constituents,
         coalesce(l.window_sales, 0) as window_sales,
         l.max_weight_share,
         case when l.constituents >= pr.min_constituents then l.link else 1 end as link,
         coalesce(l.constituents, 0) >= pr.min_constituents
           or m.month_start = pr.base_month as published
  from months m
  cross join params pr
  left join links l using (month_start)
)
select month_start,
       round((100 * exp(sum(ln(link)) over (order by month_start)))::numeric, 2) as level,
       constituents,
       window_sales,
       round(max_weight_share::numeric, 4) as max_weight_share,
       published,
       month_start = date_trunc('month', current_date)::date as provisional
from chained;

create unique index collector_car_index_month_idx on public.collector_car_index (month_start);

comment on materialized view public.collector_car_index is
  'Borsa Collector Car Index: chained, sales-weighted geometric mean of per-model rolling '
  '3-month median price relatives from BaT sold results. 100 = January 2020. Refreshed hourly.';
comment on column public.collector_car_index.level is
  'Index level; 100 at 2020-01. Carries forward in months that are not published.';
comment on column public.collector_car_index.constituents is
  'Models whose month-over-month price relative entered the month''s link.';
comment on column public.collector_car_index.window_sales is
  'Sold auctions in the constituents'' current three-month windows.';
comment on column public.collector_car_index.max_weight_share is
  'Largest single model''s share of the month''s weights.';
comment on column public.collector_car_index.published is
  'False when fewer than 10 models qualified; the level carried forward.';
comment on column public.collector_car_index.provisional is
  'True for the current month, whose three-month window is still filling.';

grant select on public.collector_car_index to anon, authenticated;

-- Five minutes after model_price_stats so the two refreshes do not overlap.
select cron.schedule(
  'refresh-collector-car-index',
  '12 * * * *',
  $$refresh materialized view concurrently public.collector_car_index$$
);
