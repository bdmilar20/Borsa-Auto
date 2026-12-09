-- Per-user preferences, watchlists and garage for the UI overhaul.
--
-- Additive: creates three new tables, touches nothing existing. Not applied
-- anywhere yet. Until it is, the app falls back to localStorage (see
-- src/lib/preferences.ts), so applying it is safe at any time:
--   supabase db push            (or paste this file into the SQL editor)
--
-- Every table is owned by auth.users(id), cascades on user delete, has RLS on,
-- and exposes per-operation policies to `authenticated` only. Policies use
-- (select auth.uid()) so the planner evaluates it once per statement.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- user_preferences: one row per user
-- ---------------------------------------------------------------------------
create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  interests_makes text[] not null default '{}',
  interests_eras text[] not null default '{}',
  owns_collector_car text check (owns_collector_car in ('yes', 'no', 'prefer_not_to_say')),
  owned_cars text[] not null default '{}',
  uses text[] not null default '{}',
  budget text,
  onboarded_at timestamptz,
  default_range text not null default '1Y'
    check (default_range in ('1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'All')),
  density text not null default 'comfortable' check (density in ('comfortable', 'compact')),
  layout jsonb not null default '{"order": [], "hidden": []}'::jsonb,
  pinned_indexes text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_watchlists: many per user; position 0 named "Watchlist" is the default
-- ---------------------------------------------------------------------------
create table public.user_watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  model_slugs text[] not null default '{}',
  position int not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_garage: cars the user owns
-- ---------------------------------------------------------------------------
create table public.user_garage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  model_slug text not null,
  year int check (year between 1885 and 2100),
  purchase_price numeric check (purchase_price >= 0),
  purchase_date date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_watchlists_user_id_idx on public.user_watchlists (user_id);
create index user_garage_user_id_idx on public.user_garage (user_id);

create trigger user_preferences_set_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();
create trigger user_watchlists_set_updated_at before update on public.user_watchlists
  for each row execute function public.set_updated_at();
create trigger user_garage_set_updated_at before update on public.user_garage
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: own rows only, per operation
-- ---------------------------------------------------------------------------
alter table public.user_preferences enable row level security;
alter table public.user_watchlists enable row level security;
alter table public.user_garage enable row level security;

create policy "user_preferences select own" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_preferences insert own" on public.user_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_preferences update own" on public.user_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_preferences delete own" on public.user_preferences
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "user_watchlists select own" on public.user_watchlists
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_watchlists insert own" on public.user_watchlists
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_watchlists update own" on public.user_watchlists
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_watchlists delete own" on public.user_watchlists
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "user_garage select own" on public.user_garage
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_garage insert own" on public.user_garage
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_garage update own" on public.user_garage
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_garage delete own" on public.user_garage
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Authenticated only; anon gets nothing.
revoke all on public.user_preferences, public.user_watchlists, public.user_garage from anon, public;
grant select, insert, update, delete on public.user_preferences to authenticated;
grant select, insert, update, delete on public.user_watchlists to authenticated;
grant select, insert, update, delete on public.user_garage to authenticated;
