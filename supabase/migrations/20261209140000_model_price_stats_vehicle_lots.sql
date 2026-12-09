-- Keep parts, memorabilia and replicas out of model prices.
--
-- BaT files non-vehicle lots under the model page they relate to, and the
-- ingest records each one as a sale of that model. On thin, expensive models
-- they dominate: the "Ford GT 2nd Generation" series contained a $43,000
-- enclosed car trailer, so one rolling month read $43k next to $1.2M months
-- and the dashboard showed "Ford GT +2686%". Of the nine "Ferrari F40" sales,
-- eight were manuals, wheels, a hood, a sign and two children's ride-ons; a
-- 2001 "300SL Gullwing-Style" SLK stretched the 300SL to 1954-2001, past the
-- client's umbrella-slug cut-off, so the 300SL vanished from default lists.
--
-- 1. public.is_vehicle_lot(title, slug): false for lots whose title names an
--    item rather than a car (ends in Manual, Sign, Engine, Wheels, Hood, ...,
--    "Wheels for ...", children's and coin-op rides, scale models), for a bare
--    trailer (a car sold "with"/"and" a trailer stays), and for replicas and
--    re-creations filed under a slug that is not itself a replica slug, and for
--    another car dressed as this one ("300SL Gullwing-Style 2001 Mercedes-Benz
--    SLK320" under the 300SL: the slug's model is named before "-Style", the
--    car after it is something else).
--    Deliberately narrow: it excludes ~900 of ~200k sales. Broad signals were
--    measured and rejected: titles with no year are mostly real cars (hot rods,
--    replicas), "cheap for the slug" lots are mostly real project cars, and
--    "X-Style" titles are mostly real cars ("RSR-Style 1977 Porsche 911S").
--    A percentile year range was also rejected: it narrows the genuine
--    mercedes-benz/amg umbrella slug and returns it to default lists.
-- 2. model_price_stats ignores those lots and adds monthly_count: how many
--    sales each rolling median rests on, so the client can refuse to quote a
--    change whose endpoints are one or two sales.
--
-- The view has no dependents; the hourly pg_cron refresh refers to it by name.
-- collector_car_index reads auctions directly and is unchanged.

create or replace function public.is_vehicle_lot(title text, slug text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  with t as (
    select coalesce(title, '') as title,
           regexp_replace(lower(split_part(coalesce(slug, ''), '/', 2)), '[^a-z0-9]', '', 'g') as slug_model,
           regexp_match(coalesce(title, ''), '^(.*?)[-–]style\M,?\s*(.*)$', 'i') as styled
  )
  select not (
    -- Title ends in the item being sold, not in a car.
    (coalesce(title, '') ~* '\m(manuals?|manual set|literature( collection)?|brochures?|signs?|engines?|transaxle|transmission|gearbox|wheels|wheelsets?|wheel set|ride|tool kit|tool roll|interior set|hood|seats|luggage( set)?|posters?|go-?kart|golf cart|memorabilia|parts( lot| collection)?|steering wheel|bumpers?|grille|clock|jacket|helmet|artwork|painting|sculpture|sofa|display model|scale model|pedal car)\s*$'
      and coalesce(title, '') !~* '(\mw/|\mwith\M)')
    -- A trailer on its own; "1954 MG TF and 20' Enclosed Trailer" is a car.
    or (coalesce(title, '') ~* '\mtrailer\s*$'
      and coalesce(title, '') !~* '(\mw/|\mwith\M|\mand\M|&)')
    or coalesce(title, '') ~* '\m(wheels?|wheelsets?|seats|engine|manual|hardtop) (for|by|from)\M'
    or coalesce(title, '') ~* '\m(children|kids?|kiddie|child)(’|'')?s? (ride|car)\M|\mcoin[- ]op|\mpedal car\M|\mride-on\M|\m\d+:\d+[- ]scale\M'
    -- A replica of the model is not the model, unless the slug is the replica market.
    or (coalesce(slug, '') !~* '(replica|re-?creation|continuation|kit)'
      and coalesce(title, '') ~* '(\mreplica\M|\mre-?creation\M)')
    -- Another car styled as this model.
    or (styled is not null
      and length(slug_model) >= 3
      and styled[2] ~ '\m(18|19|20)[0-9]{2}\M'
      and position(slug_model in regexp_replace(lower(styled[1]), '[^a-z0-9]', '', 'g')) > 0
      and position(slug_model in regexp_replace(lower(styled[2]), '[^a-z0-9]', '', 'g')) = 0)
  )
  from t
$$;

comment on function public.is_vehicle_lot(text, text) is
  'False for BaT lots filed under a model page that are not that model: parts, memorabilia, rides, bare trailers, replicas. Used by model_price_stats.';

drop materialized view public.model_price_stats;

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
    and public.is_vehicle_lot(title, bat_model_slug)
),
spread as (
  select s.slug, (s.sale_month + make_interval(months => o))::date as month_start, s.price
  from sales s
  cross join generate_series(0, 2) o
),
monthly as (
  select slug, month_start,
         round(percentile_cont(0.5) within group (order by price::double precision))::bigint as median,
         count(*)::integer as n
  from spread
  group by slug, month_start
),
models as (
  select slug,
         mode() within group (order by make) as make,
         mode() within group (order by model) as model,
         min(year)::integer as year_min,
         max(year)::integer as year_max,
         count(*)::integer as sales_total,
         count(*) filter (where sold_date > current_date - 365)::integer as sales_12m,
         max(sold_date) as last_sale_date
  from sales
  group by slug
),
series as (
  select m.slug,
         array_agg(mo.median order by g.idx) as monthly_median,
         array_agg(coalesce(mo.n, 0) order by g.idx) as monthly_count
  from models m
  cross join grid g
  left join monthly mo on mo.slug = m.slug and mo.month_start = g.month_start
  group by m.slug
)
select m.slug, m.make, m.model, m.year_min, m.year_max,
       m.sales_total, m.sales_12m, m.last_sale_date,
       (select month_start from grid where idx = 0) as first_month,
       s.monthly_median,
       s.monthly_count
from models m
join series s using (slug);

create unique index model_price_stats_slug_idx on public.model_price_stats (slug);
create index model_price_stats_make_idx on public.model_price_stats (make);

comment on materialized view public.model_price_stats is
  'Per-model sales stats and 60-month rolling 3-month median USD price (vehicle lots only, see is_vehicle_lot). monthly_count = sales behind each median. Refreshed hourly.';

grant select on public.model_price_stats to anon, authenticated;
