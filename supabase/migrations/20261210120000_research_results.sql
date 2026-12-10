-- Research briefs: the aggregates behind /research.
--
-- A brief is a market report for one scope: a make (Porsche), an index segment
-- (Blue Chip, German, ...) or the whole market. It quotes the scope's index
-- level, sales volume and sell-through, median price, top sales and price
-- distribution. Everything here is additive: no existing view changes.
-- Decision record: docs/adr/0011-research-briefs.md.
--
-- Shape:
--   research_results         filtered base: one row per sold or reserve-not-met
--                            result that the indexes are allowed to see. Not
--                            exposed to anon (like clean_sales).
--   research_scope_members   model slug -> scope (market / segment / make)
--   research_make_index      a chained index per make, same method as
--                            collector_index_segments
--   research_stats           per scope and period: sold, bid_to, median, dollars
--   research_top_sales       ten highest sales per scope and period
--   research_price_bands     sold counts per fixed price band, per scope and period
--
-- Periods. `month` is a calendar month (every month since 2020-01); `ttm` is the
-- twelve complete months ending last month; `prior_ttm` is the twelve before
-- that, so a brief can say "more than the year before" without a second query.
-- Top sales and price bands carry `ttm` for every scope and `month` for the
-- market scope only (the monthly State of the Market brief).
--
-- Why one filtered base. `is_vehicle_lot`, `is_comparable_sale` and
-- `is_collector_car` are regex functions; applying them to ~200k results takes
-- ~45 s. Materializing them once means every derived view below refreshes in
-- seconds. The filters are exactly those of `clean_sales` + `index_sales`, so a
-- brief's sold count, median and index agree with the dashboard. `bid_to`
-- results (high bid under an unmet reserve) pass the same filters, so
-- sell-through compares like with like.
--
-- Refresh. Daily at 04:40 UTC by `refresh_research()`. Briefs report complete
-- months, so an hourly refresh would buy nothing but CPU on a free-tier project.
--
-- Disk. The project's free disk is small: the first version of this base kept
-- title and url (52 MB) and the derived views then failed with "No space left on
-- device" on temp files. The base keeps only what aggregates need (25 MB); top
-- sales join `auctions` for title and url on their ten rows. Derived views
-- group by equality (no month-range joins) and run with work_mem 64MB so their
-- sorts stay in memory.
--
-- Applied to production 2026-12-10 in steps (research_results,
-- research_results_slim, research_scope_members, research_make_index,
-- research_stats, research_top_sales_and_bands, research_refresh_plain_base);
-- this file and 20261210120100_research_briefs.sql hold the final definitions.

-- ---------------------------------------------------------------------------
-- 1. Filtered base
-- ---------------------------------------------------------------------------

create materialized view public.research_results as
  select a.id,
         a.model_slug                            as slug,
         a.model_make                            as make,
         a.outcome,
         a.sold_price_usd::float8                as price,
         date_trunc('month', a.sold_date)::date  as sale_month
  from public.auctions a
  where a.outcome in ('sold', 'bid_to')
    and a.sold_price_usd > 0
    and a.model_slug is not null
    and a.sold_date is not null
    and public.is_vehicle_lot(a.title, a.bat_model_slug)
    and public.is_comparable_sale(a.title)
    and public.is_collector_car(a.model_make, a.model);

create unique index research_results_pk on public.research_results (id);
create index research_results_slug_idx on public.research_results (slug);

comment on materialized view public.research_results is
  'Sold and reserve-not-met BaT results that pass the index filters (vehicle lot, stock, collector car). '
  'Base for the research_* views; not exposed to anon.';

revoke all on public.research_results from anon, authenticated;
