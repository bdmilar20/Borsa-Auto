-- A family of indexes: one method, eight segments, plus the headline.
--
-- Before this migration there were two unrelated index implementations:
--   * `collector_car_index` — the headline, chained in Postgres, correct method,
--     but reading `auctions` raw: it priced car trailers, spare manuals and
--     Harley-Davidsons as "collector cars".
--   * `marketIndexes.ts` — regional indexes built in the browser by rebasing each
--     model to 100 at the start of a fixed five-year window and taking a
--     sales-weighted mean. That method cannot survive a model entering or leaving
--     the data mid-window, which is why it required a full 60-month history and
--     so covered a fraction of the market.
--
-- Both are replaced by one chained computation over one filtered sales base,
-- grouped by segment. The headline is just the `Market` segment, so a change to
-- the method can no longer reach the segments and leave the headline behind.
--
-- Segments (see `index_segment_members`):
--   Market                     every qualifying model
--   German Italian British      country of the make
--     Japanese American
--   Blue Chip                   models whose all-time median sale is $100k+
--   Core                        $25k-$100k
--   Attainable                  under $25k
--
-- `Top of Market` ($250k+) was measured and rejected: 22 models and 123 sales in
-- twelve years clear $1M, and even a $250k floor publishes only 19 of 83 months.
-- A segment that carries its level forward three months in four is a flat line
-- with a label, so it is not offered.
--
-- Price tiers are assigned from a model's all-time median, not its median in the
-- month being measured, so a model does not migrate between tiers as it
-- appreciates and the tier indexes measure the same basket over time.

-- ---------------------------------------------------------------------------
-- 1. The sales base
-- ---------------------------------------------------------------------------

-- The SQL twin of `isCollectorCar` in src/lib/carContext.ts. Keep the two in
-- step: the lists below are copied from it. It drops motorcycle, boat, ATV and
-- heavy-equipment makes, and the bike lines of makes that sell both (Honda and
-- Suzuki by car-line allowlist, Triumph and BMW by model name).
--
-- The modern-work-truck rule in the TS version is deliberately NOT ported: it
-- depends on a slug's production-year midpoint, which this view does not carry,
-- and a 2015 F-150 that clears five sales a rolling quarter is a real, liquid
-- part of the American market even if it is not a collector car. Trucks
-- therefore count here while they are hidden from default *lists*.
create or replace function public.is_collector_car(make text, model text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when make is null or model is null then false
    when lower(make) in (
      'harley-davidson','ducati','indian','indian-motorcycles','kawasaki','yamaha','aprilia',
      'bsa','bimota','bultaco','buell','confederate','hodaka','husqvarna','ktm','laverda',
      'matchless','montesa','moto guzzi','mv agusta','norton','polaris','puch','ural',
      'velocette','vespa','vincent','cushman','fuji','quadro','airstream','chris-craft',
      'donzi','john deere','freightliner'
    ) then false
    when model ~* '(^|[^a-z0-9])(farmall|loadstar|topkick)([^a-z0-9]|$)' then false
    -- Honda and Suzuki: only the car and kei lines are cars.
    when lower(make) in ('honda','suzuki') then model ~* '\m(accord|acty|s2000|ap1|ap2|beat|city|civic|cr-v|crx|element|fit|insight|n360|odyssey|pickup|pilot|prelude|s600|z600|nsx|ridgeline|passport|integra|alto|cappuccino|carry|every|jimny|samurai|x-90|swift|sidekick|vitara|escudo)\M'
    when lower(make) = 'triumph' and model ~* '\m(bonneville|daytona|3ta|5t|5ta|motorcycle|race bikes|rocket|scrambler|speed twin|speed triple|sprint|thunderbird|tiger|trident|trophy|thruxton|trail blazer|x-75)\M' then false
    -- BMW R, K, F, G and S series are bikes; no BMW car starts so.
    when lower(make) = 'bmw' and model ~* '^(r\s?(\d|nine|18)|k\s?\d|[fgs]\s?\d{3,4}(\s?(gs|rr|r|xr))?\M)' then false
    else true
  end;
$$;

comment on function public.is_collector_car(text, text) is
  'SQL twin of isCollectorCar in src/lib/carContext.ts: false for motorcycle, boat and '
  'heavy-equipment makes and for the bike lines of Honda, Suzuki, Triumph and BMW. '
  'Does not port the modern-work-truck rule.';

-- Every sale any index is allowed to price: sold for money, a vehicle rather
-- than a part or a trailer, and a collector car rather than a motorcycle.
-- `bid_to` results are high bids under an unmet reserve, not prices.
create or replace view public.index_sales as
  select a.bat_model_slug                        as slug,
         a.make,
         a.sold_price_usd::float8                as price,
         date_trunc('month', a.sold_date)::date  as sale_month
  from public.auctions a
  where a.outcome = 'sold'
    and a.sold_price_usd > 0
    and a.bat_model_slug is not null
    and a.sold_date is not null
    and public.is_vehicle_lot(a.title, a.bat_model_slug)
    and public.is_collector_car(a.make, a.model);

comment on view public.index_sales is
  'Sold BaT results every Borsa index is computed from: vehicle lots of collector cars, priced in USD.';

-- ---------------------------------------------------------------------------
-- 2. Segment membership
-- ---------------------------------------------------------------------------

-- Country of the make. Copied from REGION_BY_MAKE in src/lib/marketIndexes.ts
-- and EXTRA_COUNTRY in src/lib/carContext.ts, restricted to the five countries
-- with enough BaT volume to chain an index every month. Swedish, French and
-- Korean makes are mapped there but do not reach six constituents a month.
create or replace view public.index_make_country as
  select *
  from (values
    ('Audi','German'),('BMW','German'),('Mercedes-Benz','German'),('Porsche','German'),
    ('Volkswagen','German'),('Opel','German'),('NSU','German'),('Borgward','German'),
    ('Alpina','German'),('Maybach','German'),('Smart','German'),('Trabant','German'),
    ('Alfa Romeo','Italian'),('Ferrari','Italian'),('Fiat','Italian'),('Lamborghini','Italian'),
    ('Lancia','Italian'),('Maserati','Italian'),('Abarth','Italian'),('De Tomaso','Italian'),
    ('Iso','Italian'),('Bizzarrini','Italian'),('Pagani','Italian'),('Innocenti','Italian'),
    ('Autobianchi','Italian'),
    ('Aston Martin','British'),('Jaguar','British'),('Land Rover','British'),('Lotus','British'),
    ('McLaren','British'),('MG','British'),('Triumph','British'),('Austin','British'),
    ('Austin-Healey','British'),('Bentley','British'),('Rolls-Royce','British'),('Mini','British'),
    ('Morgan','British'),('TVR','British'),('Sunbeam','British'),('AC','British'),
    ('Jensen','British'),('Allard','British'),('Caterham','British'),('Noble','British'),
    ('Bristol','British'),('Lagonda','British'),('Daimler','British'),('Healey','British'),
    ('Hillman','British'),('Riley','British'),('Rover','British'),('Reliant','British'),
    ('Vauxhall','British'),
    ('Acura','Japanese'),('Datsun','Japanese'),('Honda','Japanese'),('Lexus','Japanese'),
    ('Mazda','Japanese'),('Mitsubishi','Japanese'),('Nissan','Japanese'),('Subaru','Japanese'),
    ('Toyota','Japanese'),('Infiniti','Japanese'),('Suzuki','Japanese'),('Isuzu','Japanese'),
    ('AMC','American'),('Buick','American'),('Cadillac','American'),('Chevrolet','American'),
    ('Chrysler','American'),('Dodge','American'),('Ford','American'),('GMC','American'),
    ('Jeep','American'),('Lincoln','American'),('Mercury','American'),('Oldsmobile','American'),
    ('Plymouth','American'),('Pontiac','American'),('Shelby','American'),('Studebaker','American'),
    ('Packard','American'),('International','American'),('International Harvester','American'),
    ('AM General','American'),('Auburn','American'),('Cord','American'),('Duesenberg','American'),
    ('Hudson','American'),('Nash','American'),('DeLorean','American'),('Hummer','American'),
    ('Tesla','American'),('Willys','American'),('Ram','American'),('Saleen','American')
  ) as t(make, country);

comment on view public.index_make_country is
  'Make to country of origin, for the regional indexes. Mirrors REGION_BY_MAKE in src/lib/marketIndexes.ts.';

-- One row per (model, segment). A model is in `Market`, in its country's
-- segment if the make is mapped, and in exactly one price tier.
create or replace view public.index_segment_members as
  with per_slug as (
    select slug,
           max(make) as make,
           percentile_cont(0.5) within group (order by price) as median_all
    from public.index_sales
    group by slug
  )
  select slug, 'Market'::text as segment from per_slug
  union all
  select s.slug, c.country from per_slug s join public.index_make_country c on c.make = s.make
  union all
  select slug,
         case when median_all >= 100000 then 'Blue Chip'
              when median_all >= 25000  then 'Core'
              else 'Attainable' end
  from per_slug;

comment on view public.index_segment_members is
  'Model to index segment: Market, country of make, and one price tier from the all-time median sale.';

-- ---------------------------------------------------------------------------
-- 3. The index
-- ---------------------------------------------------------------------------

-- Method, unchanged from the headline index this replaces (write-up at
-- /methodology; keep the two in step):
--
--   1. Model cells. For each model and month t, the median USD hammer price of
--      its sales in t and the two months before, with the sale count n.
--   2. Links. A model contributes to month t when its windows at t and t-1 each
--      hold min_window_sales sales. Its relative is median(t) / median(t-1);
--      relatives outside [min_relative, max_relative] are dropped as data
--      errors or extreme mix shifts.
--   3. Weights. Sold count in the twelve months before t, so weights are fixed
--      before the month being measured and liquid models count for more.
--   4. Aggregation. The month's link is the weighted geometric mean of its
--      segment's relatives. Below the segment's constituent floor the link is 1:
--      the level carries forward and `published` is false.
--   5. Chaining. Level(base_month) = 100 per segment; Level(t) = Level(t-1) * link(t).
--
-- The floor is 10 constituents for `Market` and 6 for the rest. A segment is a
-- deliberately smaller basket, and 10 would leave Italian and Blue Chip unpublished
-- in a fifth of months; 6 publishes Italian in 81 of 83 months and Blue Chip in 73,
-- while still refusing to chain a month off two or three cars.
drop materialized view if exists public.collector_index_segments;

create materialized view public.collector_index_segments as
with params as (
  select date '2020-01-01' as base_month,
         5                 as min_window_sales,
         10                as min_constituents_market,
         6                 as min_constituents_segment,
         0.5::float8       as min_relative,
         2.0::float8       as max_relative
),
months as (
  select g::date as month_start
  from params p,
       generate_series(p.base_month, date_trunc('month', current_date), interval '1 month') g
),
segments as (
  select distinct segment from public.index_segment_members
),
cells as (
  select s.slug,
         (s.sale_month + make_interval(months => o))::date as month_start,
         percentile_cont(0.5) within group (order by s.price) as median,
         count(*)::int as n
  from public.index_sales s
  cross join generate_series(0, 2) o
  group by 1, 2
),
monthly_counts as (
  select slug, sale_month, count(*)::int as n
  from public.index_sales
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
  select me.segment,
         w.month_start,
         count(*)::int as constituents,
         sum(w.window_sales)::int as window_sales,
         max(w.weight) / sum(w.weight) as max_weight_share,
         exp(sum(w.weight * ln(w.relative)) / sum(w.weight)) as link
  from weighted w
  join public.index_segment_members me on me.slug = w.slug
  group by 1, 2
),
chained as (
  select sg.segment,
         m.month_start,
         coalesce(l.constituents, 0) as constituents,
         coalesce(l.window_sales, 0) as window_sales,
         l.max_weight_share,
         case
           when coalesce(l.constituents, 0) >= case when sg.segment = 'Market'
                                                    then pr.min_constituents_market
                                                    else pr.min_constituents_segment end
             then l.link
           else 1
         end as link,
         coalesce(l.constituents, 0) >= case when sg.segment = 'Market'
                                             then pr.min_constituents_market
                                             else pr.min_constituents_segment end
           or m.month_start = pr.base_month as published
  from segments sg
  cross join months m
  cross join params pr
  left join links l on l.segment = sg.segment and l.month_start = m.month_start
)
select segment,
       month_start,
       round((100 * exp(sum(ln(link)) over (partition by segment order by month_start)))::numeric, 2) as level,
       constituents,
       window_sales,
       round(max_weight_share::numeric, 4) as max_weight_share,
       published,
       month_start = date_trunc('month', current_date)::date as provisional
from chained;

create unique index collector_index_segments_pk
  on public.collector_index_segments (segment, month_start);
create index collector_index_segments_month_idx
  on public.collector_index_segments (month_start);

comment on materialized view public.collector_index_segments is
  'Borsa index family: chained, sales-weighted geometric mean of per-model rolling 3-month '
  'median price relatives from BaT sold vehicle lots, per segment. 100 = January 2020 for '
  'every segment. Refreshed hourly.';

grant select on public.index_sales to anon, authenticated;
grant select on public.index_make_country to anon, authenticated;
grant select on public.index_segment_members to anon, authenticated;
grant select on public.collector_index_segments to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. The headline becomes a view over the family
-- ---------------------------------------------------------------------------

-- `collector_car_index` keeps its name, columns and grants so the dashboard,
-- the methodology page and `src/lib/collectorIndex.ts` are unaffected. It is now
-- the `Market` row of the family rather than its own computation, so the two can
-- no longer drift. Its levels move slightly from the old view: trailers, parts
-- and motorcycles are no longer priced as collector cars.
select cron.unschedule('refresh-collector-car-index')
where exists (select 1 from cron.job where jobname = 'refresh-collector-car-index');

drop materialized view if exists public.collector_car_index;

create view public.collector_car_index as
  select month_start, level, constituents, window_sales, max_weight_share, published, provisional
  from public.collector_index_segments
  where segment = 'Market';

comment on view public.collector_car_index is
  'Borsa Collector Car Index: the Market segment of collector_index_segments. 100 = January 2020.';

grant select on public.collector_car_index to anon, authenticated;

-- Five minutes after model_price_stats so the two refreshes do not overlap.
select cron.schedule(
  'refresh-collector-index-segments',
  '12 * * * *',
  $$refresh materialized view concurrently public.collector_index_segments$$
);
