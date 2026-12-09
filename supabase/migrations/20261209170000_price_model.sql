-- Stock-only prices, and a model of what moves a car's price.
--
-- 1. public.is_comparable_sale(title): false for a sale that is a real car but
--    not a stock example of its model. is_vehicle_lot asks "is this a car?" and
--    deliberately keeps these; this asks "is this the car the price claims to
--    describe?". Measured on 200,445 sold BaT results (2026-12-09):
--      replicas, tributes, clones, continuations ......    583
--      projects, non-runners, rollers, barn finds .......  3,494
--      modified: restomods, "-Style" builds, conversions,
--        street rods, and engine swaps ................. 16,486
--      race, track and rally cars .......................  1,182
--      excluded in all ................................. 21,242 (10.6%)
--    Engine swaps are BaT's "351-Powered 1956 Ford F-100" convention: a
--    "-Powered" engine named *before* the year is not the factory engine
--    (8,944 sales; the 3 after the year are VW dune buggies, their own slug).
--    "Safari" alone is the Pontiac Safari, so only "Safari-Style" counts; the
--    Mazda Tribute is a stock SUV, not a tribute car.
--
-- 2. public.clean_sales: the one base every price reads from. index_sales and
--    model_price_stats both read it, so the index, the screener and the car
--    page price the same set of cars. It also carries the attributes the price
--    model weighs: odometer (parsed at ingest from the title or excerpt) and
--    four title conventions BaT uses consistently — "6-Speed" for a manual
--    (only 83 titles state an automatic), "1-Owner"/"Original-Owner",
--    "N-Years-Owned", and Euro/RoW/JDM/RHD market specs.
--
-- 3. A hedonic price model (the standard method for pricing heterogeneous
--    goods: BLS, used-car guides; for cars see Lacetera, Pope & Sydnor, NBER
--    w17030). log(price) is explained by model x sale-year fixed effects plus
--    weights on the attributes. Fixed effects are absorbed by demeaning within
--    each model-year cell, so the weights compare like with like: a manual
--    993 against automatic 993s sold the same year, never against a Ferrari.
--
--    Stage 1, every clean sale (178,952, 15,442 cells), OLS on:
--      manual +8.9%, one owner -4.5%, long-owned -11.2%, no reserve -27.0%,
--      foreign spec +3.9%, newer model year within the model +1.4%/yr.
--    Stage 2, odometer, sales that state one (68,649): residual log price on
--    log miles, per model. Overall, doubling the miles costs ~12% (elasticity
--    -0.19); across the 646 models with 20+ such sales the middle half runs
--    -0.29 to -0.13. That spread (variance 0.016) is ~5x the estimation noise
--    (0.003), so per-model elasticities are real; each is shrunk toward the
--    overall one by empirical Bayes, w = tau^2 / (tau^2 + se^2), so a model
--    with a handful of sales borrows strength instead of quoting noise.
--
--    These are associations in sold results, not causes. No reserve is a
--    seller's choice and sellers hold reserves on their best cars; long-owned
--    cars are disproportionately unrestored estate cars. Unsold cars are not
--    in the data, which biases toward cars that cleared. Title status, colour
--    and condition are not in BaT's results feed, so they are not weighed.
--
-- Coefficients refresh daily (they move slowly); prices stay hourly.

-- ---------------------------------------------------------------------------
-- 1. Stock-comparable sales
-- ---------------------------------------------------------------------------

create or replace function public.is_comparable_sale(title text)
returns boolean
language sql
immutable
parallel safe
as $$
  select not (
       t ~* '\m(replica|recreation|clone|kit car|continuation)\M'
    or (t ~* '\mtribute\M' and t !~* '\mmazda tribute\M')
    or t ~* '\m(project|non-running|non-runner|roller|rolling chassis|parts car|barn find)\M'
    or t ~* '\m(modified|restomod|resto-mod|widebody|wide-body|outlaw|backdate|backdated|reimagined|customized|hot rod|street rod|rat rod|lowrider|pro-touring|conversion)\M'
    or t ~* '\m[a-z0-9.]+-(style|swapped)\M'
    or t ~* '\m[a-z0-9.]+-powered\M.*\m(18|19|20)[0-9]{2}\M'
    or t ~* '\m(race car|racecar|track car|rally car|drag car)\M'
  )
  from (select coalesce(title, '') as t) s
$$;

comment on function public.is_comparable_sale(text) is
  'False for a real car that is not a stock example of its model: replicas, projects, modified and engine-swapped cars, race cars. See migration 20261209170000.';

-- ---------------------------------------------------------------------------
-- 2. The clean base, with the attributes the price model weighs
-- ---------------------------------------------------------------------------

create or replace view public.clean_sales
with (security_invoker = true) as
  select a.id,
         a.bat_model_slug                                   as slug,
         a.make,
         a.model,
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
                                                            as foreign_spec
  from public.auctions a
  where a.outcome = 'sold'
    and a.sold_price_usd > 0
    and a.bat_model_slug is not null
    and a.sold_date is not null
    and public.is_vehicle_lot(a.title, a.bat_model_slug)
    and public.is_comparable_sale(a.title);

comment on view public.clean_sales is
  'Sold BaT vehicle lots that are stock examples of their model, with the attributes the price model weighs. Every price in the app reads from it.';

-- Internal: read by the views and the price model, not by clients.
revoke all on public.clean_sales from anon, authenticated;

-- Same columns as before, so collector_index_segments keeps depending on it.
create or replace view public.index_sales as
  select slug, make, price, sale_month
  from public.clean_sales
  where public.is_collector_car(make, model);

comment on view public.index_sales is
  'Sold BaT results every Borsa index is computed from: stock collector cars (clean_sales), priced in USD.';

-- model_price_stats has no dependents; the hourly cron refers to it by name.
drop materialized view public.model_price_stats;

create materialized view public.model_price_stats as
with grid as (
  select g as idx,
         (date_trunc('month', current_date)::date - make_interval(months => 59 - g))::date as month_start
  from generate_series(0, 59) g
),
sales as (
  select slug, make, model, year, sold_date, price, sale_month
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
  'Per-model sales stats and 60-month rolling 3-month median USD price of stock examples (clean_sales). monthly_count = sales behind each median. Refreshed hourly.';

grant select on public.model_price_stats to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. The price model
-- ---------------------------------------------------------------------------

-- Solves (X'X) beta = X'y by Gauss-Jordan with partial pivoting. xtx is the
-- k x k matrix flattened row-major. Returns beta and the diagonal of the
-- inverse, which the caller scales by the residual variance for standard
-- errors. k is the number of attributes (six), so there is no case for a
-- numerics extension.
create or replace function public.ols_solve(
  xtx float8[], xty float8[], out beta float8[], out inv_diag float8[]
)
language plpgsql
immutable
as $$
declare
  k   integer := array_length(xty, 1);
  w   integer := 2 * k + 1;              -- [ X'X | I | X'y ]
  m   float8[];
  i integer; j integer; c integer; p integer;
  piv float8; f float8; tmp float8;
begin
  if array_length(xtx, 1) is distinct from k * k then
    raise exception 'ols_solve: xtx has % entries, expected %', array_length(xtx, 1), k * k;
  end if;
  m := array_fill(0::float8, array[k * w]);
  for i in 1..k loop
    for j in 1..k loop m[(i - 1) * w + j] := xtx[(i - 1) * k + j]; end loop;
    m[(i - 1) * w + k + i] := 1;
    m[(i - 1) * w + w] := xty[i];
  end loop;
  for c in 1..k loop
    p := c;
    for i in c + 1..k loop
      if abs(m[(i - 1) * w + c]) > abs(m[(p - 1) * w + c]) then p := i; end if;
    end loop;
    if abs(m[(p - 1) * w + c]) < 1e-12 then
      raise exception 'ols_solve: singular matrix at column %', c;
    end if;
    if p <> c then
      for j in 1..w loop
        tmp := m[(c - 1) * w + j];
        m[(c - 1) * w + j] := m[(p - 1) * w + j];
        m[(p - 1) * w + j] := tmp;
      end loop;
    end if;
    piv := m[(c - 1) * w + c];
    for j in 1..w loop m[(c - 1) * w + j] := m[(c - 1) * w + j] / piv; end loop;
    for i in 1..k loop
      if i <> c then
        f := m[(i - 1) * w + c];
        if f <> 0 then
          for j in 1..w loop m[(i - 1) * w + j] := m[(i - 1) * w + j] - f * m[(c - 1) * w + j]; end loop;
        end if;
      end if;
    end loop;
  end loop;
  beta := array_fill(0::float8, array[k]);
  inv_diag := array_fill(0::float8, array[k]);
  for i in 1..k loop
    beta[i] := m[(i - 1) * w + w];
    inv_diag[i] := m[(i - 1) * w + k + i];
  end loop;
end
$$;

-- One row per weight. coef is in log points: exp(coef) - 1 is the % effect.
-- 'mileage' is the overall elasticity (per log mile); per-model elasticities
-- live in model_price_drivers.
create table public.price_model_terms (
  term       text primary key,
  coef       float8      not null,
  se         float8      not null,
  n          integer     not null,
  fitted_at  timestamptz not null default now()
);

comment on table public.price_model_terms is
  'Hedonic price model weights, log points. n = sales carrying the attribute (all sales for model_year). Rebuilt daily by refresh_price_model().';

-- Per model: its own mileage elasticity, and the attribute mix behind its
-- median price, so an estimate can be centred on that median.
create table public.model_price_drivers (
  slug                text primary key,
  n_sales             integer     not null,
  n_miles             integer     not null,
  ref_miles           integer,
  mileage_raw         float8,
  mileage_se          float8,
  mileage_elasticity  float8      not null,
  share_manual        float8      not null,
  share_one_owner     float8      not null,
  share_long_owned    float8      not null,
  share_no_reserve    float8      not null,
  share_foreign_spec  float8      not null,
  mean_year           float8,
  fitted_at           timestamptz not null default now()
);

comment on table public.model_price_drivers is
  'Per-model mileage elasticity (shrunk toward the overall one) and attribute shares behind the model median. Rebuilt daily by refresh_price_model().';

alter table public.price_model_terms enable row level security;
alter table public.model_price_drivers enable row level security;

create policy "Price model weights are public"
  on public.price_model_terms for select to anon, authenticated using (true);
create policy "Model price drivers are public"
  on public.model_price_drivers for select to anon, authenticated using (true);

grant select on public.price_model_terms to anon, authenticated;
grant select on public.model_price_drivers to anon, authenticated;

create or replace function public.refresh_price_model()
returns void
language plpgsql
as $$
declare
  -- v_ prefix: these share names with column aliases in the queries below.
  v_s     record;
  v_sol   record;
  v_beta  float8[];
  v_sse   float8;
  v_s2    float8;
  v_g     record;
  v_names text[] := array['manual', 'one_owner', 'long_owned', 'no_reserve', 'foreign_spec', 'model_year'];
  i       integer;
begin
  -- Stage 1: attribute weights, model x sale-year fixed effects by demeaning.
  with base as (
    select slug, extract(year from sold_date)::integer as sy, ln(price) as y,
           manual::integer::float8 as x1, one_owner::integer::float8 as x2,
           long_owned::integer::float8 as x3, no_reserve::integer::float8 as x4,
           foreign_spec::integer::float8 as x5, year::float8 as x6
    from public.clean_sales
    where year is not null
  ), d as (
    select y - avg(y) over w as y,
           x1 - avg(x1) over w as x1, x2 - avg(x2) over w as x2, x3 - avg(x3) over w as x3,
           x4 - avg(x4) over w as x4, x5 - avg(x5) over w as x5, x6 - avg(x6) over w as x6
    from base window w as (partition by slug, sy)
  )
  select (select count(*) from base) as n,
         (select count(*) from (select distinct slug, sy from base) c) as cells,
         (select array[sum(x1), sum(x2), sum(x3), sum(x4), sum(x5), count(*)]::float8[] from base) as nflag,
         sum(x1*x1) a11, sum(x1*x2) a12, sum(x1*x3) a13, sum(x1*x4) a14, sum(x1*x5) a15, sum(x1*x6) a16,
         sum(x2*x2) a22, sum(x2*x3) a23, sum(x2*x4) a24, sum(x2*x5) a25, sum(x2*x6) a26,
         sum(x3*x3) a33, sum(x3*x4) a34, sum(x3*x5) a35, sum(x3*x6) a36,
         sum(x4*x4) a44, sum(x4*x5) a45, sum(x4*x6) a46,
         sum(x5*x5) a55, sum(x5*x6) a56,
         sum(x6*x6) a66,
         array[sum(x1*y), sum(x2*y), sum(x3*y), sum(x4*y), sum(x5*y), sum(x6*y)]::float8[] as xty,
         sum(y*y) as yy
  into v_s
  from d;

  select * into v_sol from public.ols_solve(
    array[v_s.a11, v_s.a12, v_s.a13, v_s.a14, v_s.a15, v_s.a16,
          v_s.a12, v_s.a22, v_s.a23, v_s.a24, v_s.a25, v_s.a26,
          v_s.a13, v_s.a23, v_s.a33, v_s.a34, v_s.a35, v_s.a36,
          v_s.a14, v_s.a24, v_s.a34, v_s.a44, v_s.a45, v_s.a46,
          v_s.a15, v_s.a25, v_s.a35, v_s.a45, v_s.a55, v_s.a56,
          v_s.a16, v_s.a26, v_s.a36, v_s.a46, v_s.a56, v_s.a66]::float8[],
    v_s.xty);
  v_beta := v_sol.beta;

  v_sse := v_s.yy;
  for i in 1..6 loop v_sse := v_sse - v_beta[i] * v_s.xty[i]; end loop;
  v_s2 := v_sse / (v_s.n - 6 - v_s.cells);

  delete from public.price_model_terms;
  for i in 1..6 loop
    insert into public.price_model_terms (term, coef, se, n)
    values (v_names[i], v_beta[i], sqrt(v_s2 * v_sol.inv_diag[i]), v_s.nflag[i]::integer);
  end loop;

  -- Stage 2: mileage, on the stage-1 residual, per model with shrinkage.
  delete from public.model_price_drivers;

  with base as (
    select slug, extract(year from sold_date)::integer as sy,
           ln(price) - (v_beta[1] * manual::integer + v_beta[2] * one_owner::integer + v_beta[3] * long_owned::integer
                        + v_beta[4] * no_reserve::integer + v_beta[5] * foreign_spec::integer + v_beta[6] * year) as y,
           ln(greatest(miles, 100)::float8) as x
    from public.clean_sales
    where miles is not null and year is not null
  ), d as (
    select slug, sy, y - avg(y) over w as y, x - avg(x) over w as x, count(*) over w as cn
    from base window w as (partition by slug, sy)
  )
  select sum(x*y) / sum(x*x) as b,
         sum(x*x) as sxx, sum(x*y) as sxy, sum(y*y) as syy,
         count(*) as n,
         (select count(*) from (select distinct slug, sy from base) c) as cells
  into v_g
  from d where cn > 1;

  insert into public.price_model_terms (term, coef, se, n)
  values ('mileage', v_g.b, sqrt(((v_g.syy - v_g.b * v_g.sxy) / (v_g.n - 1 - v_g.cells)) / v_g.sxx), v_g.n);

  with base as (
    select slug, extract(year from sold_date)::integer as sy,
           ln(price) - (v_beta[1] * manual::integer + v_beta[2] * one_owner::integer + v_beta[3] * long_owned::integer
                        + v_beta[4] * no_reserve::integer + v_beta[5] * foreign_spec::integer + v_beta[6] * year) as y,
           ln(greatest(miles, 100)::float8) as x
    from public.clean_sales
    where miles is not null and year is not null
  ), d as (
    select slug, y - avg(y) over w as y, x - avg(x) over w as x, count(*) over w as cn
    from base window w as (partition by slug, sy)
  ), per as (
    select slug,
           count(*) filter (where cn > 1) as n,
           sum(x*y) / nullif(sum(x*x), 0) as b,
           sum(x*x) as sxx,
           sum(y*y) - sum(x*y) ^ 2 / nullif(sum(x*x), 0) as sse
    from d group by slug
  ), est as (
    select slug, n, b,
           case when n > 4 and sxx > 0 then sse / (n - 2) / sxx end as se2
    from per
  ), spread as (
    -- Between-model variance of true elasticities: observed spread less noise.
    select greatest(var_samp(b) - avg(se2), 1e-4) as tau2
    from est where n >= 20 and se2 is not null
  ), mix as (
    select slug,
           count(*)                                   as n_sales,
           count(miles)                               as n_miles,
           percentile_disc(0.5) within group (order by miles) as ref_miles,
           avg(manual::integer)                       as share_manual,
           avg(one_owner::integer)                    as share_one_owner,
           avg(long_owned::integer)                   as share_long_owned,
           avg(no_reserve::integer)                   as share_no_reserve,
           avg(foreign_spec::integer)                 as share_foreign_spec,
           avg(year)                                  as mean_year
    from public.clean_sales
    group by slug
  )
  insert into public.model_price_drivers (
    slug, n_sales, n_miles, ref_miles, mileage_raw, mileage_se, mileage_elasticity,
    share_manual, share_one_owner, share_long_owned, share_no_reserve, share_foreign_spec, mean_year)
  select m.slug, m.n_sales, m.n_miles, m.ref_miles,
         e.b, sqrt(e.se2),
         case when e.se2 is null or e.b is null then v_g.b
              else (sp.tau2 * e.b + e.se2 * v_g.b) / (sp.tau2 + e.se2) end,
         m.share_manual, m.share_one_owner, m.share_long_owned, m.share_no_reserve,
         m.share_foreign_spec, m.mean_year
  from mix m
  cross join spread sp
  left join est e on e.slug = m.slug;
end
$$;

comment on function public.refresh_price_model() is
  'Refits the hedonic price model from clean_sales into price_model_terms and model_price_drivers. Daily via pg_cron.';

-- Heavy: never callable through the API.
revoke execute on function public.refresh_price_model() from public, anon, authenticated;

select cron.schedule('refresh-price-model', '25 4 * * *', 'select public.refresh_price_model()');
