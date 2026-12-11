-- Security sweep after #25–#33. Everything here tightens; nothing changes
-- or removes data.
--
-- 1. upsert_model() and ols_solve() still carried Postgres's default EXECUTE
--    grant to PUBLIC. 20261210051628 revoked them from anon and authenticated,
--    but those roles inherit through PUBLIC, so the revoke did nothing. Both are
--    SECURITY INVOKER (upsert_model writes nothing for a role without INSERT on
--    models), so this closes an unneeded API surface rather than an exploit.
--    The ingest (service_role) and the price-model refresh (cron, postgres)
--    keep their own grants.
-- 2. model_price_stats and collector_index_segments are materialized views
--    that still carried the default write grants. Postgres refuses writes to a
--    materialized view, so this matches the research_* and data_quality_*
--    views, which grant SELECT only.
-- 3. The app renders auctions.url, live_auctions.url and
--    model_photos.licence_url as link targets. Only the service role can write
--    them, but a javascript: URL from a source feed would run on click, and
--    React 18 does not block it. A CHECK on the scheme makes that impossible
--    for every client. All 256k current rows already pass. The constraints are
--    added NOT VALID and then validated, so the scan of auctions does not block
--    reads.

revoke execute on function public.upsert_model(ltree, text, text, text, text, text, smallint, smallint, text, integer, text) from public;
revoke execute on function public.ols_solve(double precision[], double precision[]) from public;

revoke insert, update, delete, truncate, references, trigger on public.model_price_stats from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.collector_index_segments from anon, authenticated;

alter table public.auctions add constraint auctions_url_https check (url ~ '^https://') not valid;
alter table public.auctions validate constraint auctions_url_https;

alter table public.live_auctions add constraint live_auctions_url_https check (url ~ '^https://') not valid;
alter table public.live_auctions validate constraint live_auctions_url_https;

alter table public.model_photos add constraint model_photos_licence_url_https
  check (licence_url is null or licence_url ~ '^https://') not valid;
alter table public.model_photos validate constraint model_photos_licence_url_https;
