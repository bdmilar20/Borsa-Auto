-- Prepare auctions for the BaT listings-filter backfill (scripts/ingest).

-- The 286 rows from the retired Apify scraper are superseded by the backfill.
delete from public.auctions;

alter table public.auctions
  add column title text,
  add column outcome text check (outcome in ('sold', 'bid_to')),
  add column bat_listing_id bigint,
  add column bat_model_slug text,
  drop column raw_payload;

comment on column public.auctions.outcome is
  'sold = hammer price; bid_to = reserve not met, sold_price holds the high bid.';
comment on column public.auctions.bat_model_slug is
  'BaT model page the listing was ingested from, e.g. porsche/993.';

-- auctions_url_unique already enforces this; the extra index only slowed writes.
drop index public.auctions_url_key;

-- Charts and comps filter by model and date.
create index auctions_make_model_sold_date_idx
  on public.auctions (make, model, sold_date desc);
create index auctions_sold_date_idx on public.auctions (sold_date desc);
