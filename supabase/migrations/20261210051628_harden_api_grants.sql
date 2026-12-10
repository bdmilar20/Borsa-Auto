-- Security audit, 2026-12-10: least-privilege grants for the Data API roles.
--
-- Supabase's default privileges give `anon` and `authenticated` every table
-- privilege (INSERT, UPDATE, DELETE, TRUNCATE, ...) on each new relation in
-- `public`, and rely on RLS to stop writes. That holds for tables, but not for
-- views: `index_sales` was an auto-updatable view without security_invoker, so
-- it ran as its owner (postgres, which bypasses RLS) and the publishable key
-- could DELETE or UPDATE `auctions` rows through
-- `/rest/v1/index_sales?slug=eq.<slug>`. Verified in a rolled-back transaction
-- before this migration. No request to index_sales appears in the API logs,
-- but the free plan keeps only the last 24 hours of them.
--
-- This migration is additive: it only revokes privileges nobody uses and sets
-- view options. No data, table, policy or read path changes. The app reads
-- auctions, live_auctions, model_price_stats, collector_car_index,
-- collector_index_segments, model_price_drivers and price_model_terms (SELECT),
-- the three user_* tables (CRUD under RLS) and rpc/delete_own_account; all of
-- that keeps working. Ingest uses the secret key (service_role), untouched.

-- 1. Views: read-only for API roles; run with the caller's permissions where
--    the caller can already read the underlying data.
revoke insert, update, delete, truncate, references, trigger
  on public.index_sales, public.index_segment_members, public.index_make_country,
     public.collector_car_index, public.model_market_stats, public.clean_sales
  from anon, authenticated;

-- Internal building blocks of the collector_index_segments materialized view.
-- The client never reads them; the refresh runs as postgres.
revoke select on public.index_sales, public.index_segment_members
  from anon, authenticated;

alter view public.index_sales set (security_invoker = true);
alter view public.index_segment_members set (security_invoker = true);
-- A VALUES list; nothing underneath to protect.
alter view public.index_make_country set (security_invoker = true);
-- Reads the collector_index_segments materialized view, which anon can SELECT.
alter view public.collector_car_index set (security_invoker = true);

-- 2. Market-data tables are written only by ingest (service_role). RLS already
--    blocks API writes (SELECT-only or no policies); TRUNCATE is not subject to
--    RLS, so remove write privileges outright.
revoke insert, update, delete, truncate, references, trigger
  on public.auctions, public.live_auctions, public.models, public.model_aliases,
     public.model_price_drivers, public.price_model_terms, public.car_models,
     public.market_indexes, public.price_history, public.similar_cars,
     public.value_impact_factors
  from anon, authenticated;

-- 3. Per-user tables keep CRUD under their own-row RLS policies.
revoke truncate, references, trigger
  on public.user_garage, public.user_preferences, public.user_watchlists
  from authenticated;

-- 4. The landing interest form was retired on 2026-12-09 (docs/PROJECT.md),
--    but `waitlist` still accepted anonymous INSERTs, each of which emails the
--    owner through the notification outbox. Close it; rows are kept. To
--    reopen: grant insert on public.waitlist to anon, authenticated;
revoke insert, update, delete, truncate, references, trigger, select
  on public.waitlist
  from anon, authenticated;

-- 5. Functions only the database itself calls. ols_solve is unbounded numeric
--    work; upsert_model writes the taxonomy (RLS blocks it, but it has no API use).
revoke execute on function public.ols_solve(double precision[], double precision[]) from anon, authenticated;
revoke execute on function public.upsert_model(ltree, text, text, text, text, text, smallint, smallint, text, integer, text) from anon, authenticated;

-- 6. Pin search_path on functions that lacked one (advisor 0011). The value
--    equals the database default ("$user", public, extensions), so behaviour
--    is unchanged; it only stops a caller's search_path from redirecting
--    unqualified names.
alter function public.models_set_path() set search_path = public, extensions, pg_temp;
alter function public.parse_make_from_bat_url(text) set search_path = public, extensions, pg_temp;
alter function public.normalize_make(text) set search_path = public, extensions, pg_temp;
alter function public.auctions_before_insert() set search_path = public, extensions, pg_temp;
alter function public.parse_year_from_bat_url(text) set search_path = public, extensions, pg_temp;
alter function public.parse_model_from_bat_url(text) set search_path = public, extensions, pg_temp;
alter function public.upsert_model(ltree, text, text, text, text, text, smallint, smallint, text, integer, text) set search_path = public, extensions, pg_temp;
alter function public.classify_auction_model(text, text, integer, text) set search_path = public, extensions, pg_temp;
alter function public.ols_solve(double precision[], double precision[]) set search_path = public, extensions, pg_temp;
alter function public.refresh_price_model() set search_path = public, extensions, pg_temp;
alter function public.is_comparable_sale(text) set search_path = public, extensions, pg_temp;
