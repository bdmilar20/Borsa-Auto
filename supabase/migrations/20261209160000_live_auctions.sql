-- Auctions running right now on Bring a Trailer.
--
-- Until this table existed, the LIVE and ENDING SOON tabs rendered
-- `src/data/mockData.ts`: invented cars with invented bids and a `timeLeft`
-- string like "2d 4h" frozen at module load.
--
-- Source: https://bringatrailer.com/auctions/ server-renders every running
-- listing into a `var auctionsCurrentInitialData` object — about 1,200 of them
-- in a single request. That is the whole live set, so each ingest run is a full
-- sync: upsert everything in the payload, then delete any row the payload no
-- longer contains (the auction ended). `scripts/ingest/live.ts` does both.
--
-- The `listings-filter` POST route the results ingest uses serves *completed*
-- auctions only and is not an alternative here.
--
-- Rows are a snapshot, not history. `current_bid` is whatever the bid was when
-- the job last ran, which is why `fetched_at` exists and the UI quotes it: an
-- hourly job is cheap and keeps the repo inside GitHub Actions' free minutes,
-- but it means a bid can be an hour stale. Nothing is derived from this table —
-- prices and indexes come from `auctions`, which only ever holds settled
-- results.

create table public.live_auctions (
  bat_listing_id  bigint primary key,
  url             text        not null,
  title           text        not null,
  year            integer,
  make            text,
  current_bid     bigint,
  currency        text        not null default 'USD',
  no_reserve      boolean     not null default false,
  ends_at         timestamptz not null,
  thumbnail_url   text,
  country_code    text,
  excerpt         text,
  fetched_at      timestamptz not null default now()
);

comment on table public.live_auctions is
  'Running BaT auctions, full-synced hourly from the auctions page by scripts/ingest/live.ts. '
  'A snapshot: current_bid is as of fetched_at. Never an input to prices or indexes.';
comment on column public.live_auctions.make is
  'Derived from the listing URL slug against the makes already in auctions; null when no make matched.';
comment on column public.live_auctions.current_bid is
  'The high bid in `currency` when the job last ran. Not a price: the auction has not ended.';
comment on column public.live_auctions.fetched_at is
  'When this row was last written. The UI quotes it so an hour-old bid is not read as live.';

-- Belt and braces on top of the ingest's "must have a year" rule: this catches a
-- lot that does carry a year but is not a car, such as "1968 Chevrolet Camaro
-- Z/28 302 Engine" or a set of wheels. Same function the price data uses, so the
-- two cannot disagree about what counts as a vehicle. Generated rather than
-- written by the ingest because `is_vehicle_lot` is SQL and the ingest is Node.
alter table public.live_auctions
  add column is_vehicle boolean
  generated always as (public.is_vehicle_lot(title, null)) stored;

comment on column public.live_auctions.is_vehicle is
  'False for parts, signs and memorabilia. The UI reads only true rows.';

-- "Ending soon", over the cars only, is the ordering the UI asks for.
create index live_auctions_ends_at_idx on public.live_auctions (ends_at) where is_vehicle;

alter table public.live_auctions enable row level security;

-- Public data from a public page: everyone reads, nobody writes. Ingest uses the
-- secret key, which bypasses RLS. Without an explicit read policy an RLS-enabled
-- table returns zero rows to the anon key, silently.
create policy "live auctions are readable by everyone"
  on public.live_auctions for select
  to anon, authenticated
  using (true);

grant select on public.live_auctions to anon, authenticated;
