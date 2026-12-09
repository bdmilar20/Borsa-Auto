-- Applied to production 2026-12-09 by running the statement on its own (execute_sql),
-- so it is not in supabase_migrations.schema_migrations. Index verified valid and
-- used by the snapshot's sold-in-12-months count (Index Only Scan).
--
-- Why: the dashboard's market snapshot counts sold / bid_to auctions over the last
-- 12 months and picks the top sale. On a cold anon connection those queries scan
-- `auctions` and hit Postgres's ~3s statement timeout (HTTP 500), then succeed on
-- retry once the cache is warm. Existing indexes cover (sold_date), (make, model,
-- sold_date) and (bat_model_slug, sold_date), none of which lead with `outcome`.
--
-- `concurrently` cannot run inside a transaction block: apply this file on its own
-- (psql -f, or the SQL editor one statement at a time), not through a wrapped
-- migration runner.

create index concurrently if not exists auctions_outcome_sold_date_idx
  on public.auctions (outcome, sold_date desc);
