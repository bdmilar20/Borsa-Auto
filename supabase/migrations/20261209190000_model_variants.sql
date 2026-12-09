-- Split BaT's coarse model pages into the models collectors actually price.
--
-- BaT files a sale under one model page (`bat_model_slug`), and those pages are
-- coarse. lamborghini/aventador holds base Aventadors, the SV, SVJ and Ultimae
-- (1.5-2x the price), and two different cars built on its parts: the 2022
-- Countach LPI 800-4 and the Sián FKP 37, both over $2M. Priced as one model,
-- a single Countach sale was the Aventador's monthly median in September 2024,
-- and none of those variants could be searched for.
--
-- `model_slug_rules` moves a sale to its own model when its title matches a
-- rule written for its BaT page. Each sale carries the result in
-- `auctions.model_slug` / `model_name` / `model_make` (a trigger keeps them
-- current on ingest; `apply_model_slug_rules()` recomputes every row after the
-- rules change). With no matching rule, a sale keeps its BaT page.
--
-- `clean_sales` reads the resolved model, so every price, index, and the price
-- model follow. `model_price_stats` gains `parent_slug`: the BaT page a variant
-- was split from, so a variant page can link back and the parent can list it.

-- ---------------------------------------------------------------------------
-- 1. Rules
-- ---------------------------------------------------------------------------

create table public.model_slug_rules (
  id           serial primary key,
  parent_slug  text    not null,          -- the BaT page the rule applies to
  pattern      text    not null,          -- case-insensitive ARE regex on the title
  target_slug  text    not null,          -- a new variant slug, or another BaT page
  target_model text    not null,          -- display name, e.g. "Aventador SVJ"
  target_make  text,                      -- only when the car is another make
  priority     integer not null default 50, -- lowest first; first match wins
  kind         text    not null check (kind in ('variant', 'misfile')),
  reason       text,
  unique (parent_slug, pattern)
);

create index model_slug_rules_parent_idx on public.model_slug_rules (parent_slug, priority);

comment on table public.model_slug_rules is
  'Title rules that move a sale off its BaT model page onto its own variant (Aventador SVJ) or the right model (a Countach filed under Aventador). See apply_model_slug_rules().';

alter table public.model_slug_rules enable row level security;
-- Internal: clients see the result through model_price_stats, not the rules.
revoke all on public.model_slug_rules from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The resolved model on every sale
-- ---------------------------------------------------------------------------

alter table public.auctions
  add column model_slug text,
  add column model_name text,
  add column model_make text;

comment on column public.auctions.model_slug is
  'The model this sale is priced as: bat_model_slug unless a model_slug_rules rule moved it. Every app read keys on this, not bat_model_slug.';

create or replace function public.resolve_model(p_bat_slug text, p_title text)
returns table (slug text, model text, make text)
language sql
stable
parallel safe
set search_path = ''
as $$
  select r.target_slug, r.target_model, r.target_make
  from public.model_slug_rules r
  where r.parent_slug = p_bat_slug
    and coalesce(p_title, '') ~* r.pattern
  order by r.priority, r.id
  limit 1
$$;

create or replace function public.auctions_resolve_model()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from public.resolve_model(new.bat_model_slug, new.title);
  new.model_slug := coalesce(v.slug, new.bat_model_slug);
  new.model_name := coalesce(v.model, new.model);
  new.model_make := coalesce(v.make, new.make);
  return new;
end
$$;

-- Named to sort after trg_auctions_before_insert, which fills make/model from
-- the URL: BEFORE triggers fire in name order.
create trigger trg_auctions_resolve_model
  before insert or update of title, bat_model_slug, make, model on public.auctions
  for each row execute function public.auctions_resolve_model();

-- Recomputes every sale after the rules change. Returns rows changed.
create or replace function public.apply_model_slug_rules()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
begin
  with resolved as (
    select a.id,
           coalesce(r.slug, a.bat_model_slug) as s,
           coalesce(r.model, a.model)         as m,
           coalesce(r.make, a.make)           as k
    from public.auctions a
    left join lateral public.resolve_model(a.bat_model_slug, a.title) r on true
  )
  update public.auctions a
  set model_slug = x.s, model_name = x.m, model_make = x.k
  from resolved x
  where a.id = x.id
    and (a.model_slug, a.model_name, a.model_make) is distinct from (x.s, x.m, x.k);
  get diagnostics v_n = row_count;
  return v_n;
end
$$;

revoke execute on function public.apply_model_slug_rules() from public, anon, authenticated;

select public.apply_model_slug_rules();

create index auctions_model_slug_sold_date_idx on public.auctions (model_slug, sold_date);

-- ---------------------------------------------------------------------------
-- 3. Prices follow the resolved model
-- ---------------------------------------------------------------------------

-- Same columns as before plus two at the end, so dependents keep working.
create or replace view public.clean_sales
with (security_invoker = true) as
  select a.id,
         a.model_slug                                       as slug,
         a.model_make                                       as make,
         a.model_name                                       as model,
         a.year,
         a.sold_date,
         date_trunc('month', a.sold_date)::date             as sale_month,
         a.sold_price_usd::float8                           as price,
         case when a.mileage between 1 and 500000 then a.mileage::integer end as miles,
         (a.title ~* '\m[3-7]-speed\M'
           and a.title !~* '(automatic|tiptronic|pdk|dct|smg|dsg|e-gear|sequential|cvt|dual-clutch|powerglide|hydra-matic)')
                                                            as manual,
         a.title ~* '\m(1-owner|one-owner|original-owner|single-owner|single-family-owned|one-family)\M'
                                                            as one_owner,
         a.title ~* '\m[0-9]+-years?-owned\M'               as long_owned,
         not a.has_reserve                                  as no_reserve,
         a.title ~* '\m(euro|row|european-market|jdm|right-hand-drive|rhd|uk-market|japanese-market|canadian-market|grey-market)\M'
                                                            as foreign_spec,
         a.bat_model_slug                                   as parent_slug,
         a.model                                            as bat_model
  from public.auctions a
  where a.outcome = 'sold'
    and a.sold_price_usd > 0
    and a.model_slug is not null
    and a.sold_date is not null
    and public.is_vehicle_lot(a.title, a.bat_model_slug)
    and public.is_comparable_sale(a.title);

-- Collector-car filtering stays on BaT's own model name: a variant name like
-- "Aventador SVJ" should not change whether a lot counts as a car.
create or replace view public.index_sales as
  select slug, make, price, sale_month
  from public.clean_sales
  where public.is_collector_car(make, bat_model);

drop materialized view public.model_price_stats;

create materialized view public.model_price_stats as
with grid as (
  select g as idx,
         (date_trunc('month', current_date)::date - make_interval(months => 59 - g))::date as month_start
  from generate_series(0, 59) g
),
sales as (
  select slug, make, model, year, sold_date, price, sale_month, parent_slug
  from public.clean_sales
),
spread as (
  select s.slug, (s.sale_month + make_interval(months => o))::date as month_start, s.price
  from sales s
  cross join generate_series(0, 2) o
),
monthly as (
  select slug, month_start,
         round(percentile_cont(0.5) within group (order by price))::bigint as median,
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
         max(sold_date) as last_sale_date,
         mode() within group (order by parent_slug) as parent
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
       s.monthly_count,
       nullif(m.parent, m.slug) as parent_slug
from models m
join series s using (slug);

create unique index model_price_stats_slug_idx on public.model_price_stats (slug);
create index model_price_stats_make_idx on public.model_price_stats (make);
create index model_price_stats_parent_idx on public.model_price_stats (parent_slug);

comment on materialized view public.model_price_stats is
  'Per-model sales stats and 60-month rolling 3-month median USD price of stock examples (clean_sales). monthly_count = sales behind each median. parent_slug = the BaT page a variant was split from. Refreshed hourly.';

grant select on public.model_price_stats to anon, authenticated;
