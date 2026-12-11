-- Top-sale lookups walk hammer prices from the top instead of sorting a year.
--
-- The dashboard's market snapshot ("top sale, last 12 months") and the brand page's top
-- sales read every sold row in the window by (outcome, sold_date), then sorted on price:
-- ~40k rows read to return one, 4-11 s on the project's shared CPU. With these indexes
-- the planner reads prices in descending order and stops at the first row inside the
-- window (3.8 ms in EXPLAIN ANALYZE after applying, 2026-12-11).
--
-- Partial on sold, priced rows: those are the only rows either query reads, and it keeps
-- the indexes a fraction of the table's size.

create index if not exists auctions_sold_price_idx
  on public.auctions (sold_price_usd desc)
  where outcome = 'sold' and sold_price_usd is not null;

create index if not exists auctions_make_sold_price_idx
  on public.auctions (make, sold_price_usd desc)
  where outcome = 'sold' and sold_price_usd is not null;
