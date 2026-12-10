# Change log — Borsa Auto

Dated log of meaningful changes, **newest first**. Claude appends an entry at the end of any
turn that changed code (rule in `CLAUDE.md`). Read the top few entries at the start of a
session to see what recently happened.

Format: `## YYYY-MM-DD — summary`, then bullets for what changed, which files, and anything a
future session would get wrong without knowing it. Terse and factual. Include the commit hash
once the change is committed.

---

## 2026-12-09 — Decode HTML entities in titles

- 9,207 sale titles and 8 live titles still read "4&#215;4", "&#8220;…&#8221;", "5&#8242;":
  the ingest's `decodeEntities` (scripts/ingest/bat.ts) only knew a hand-picked list, and older
  rows predate it. It now decodes every numeric entity (decimal/hex) and common named ones,
  once; nbsp becomes a space; unknown names and invalid code points stay as written. Tests in
  `bat.test.ts`.
- Migration `20261209210000_decode_title_entities.sql` backfilled both tables with a SQL twin of
  the decoder, then dropped it. The title update fired `trg_auctions_resolve_model`; no sale
  changed model (the three "×" rules already accept both forms).

## 2026-12-09 — Add a Cars & Bids file importer

- `scripts/ingest/cars-and-bids.ts` validates a local NDJSON file of authorized results and optionally imports it to `auctions` with `source = 'carsandbids'`. It uses the shared URL-conflict writer, so re-running a file skips existing URLs.
- An approved Cars & Bids export or collection agreement is still needed for the first backfill. The importer preserves sold and reserve-not-met outcomes and leaves model matching to a future integration.

## 2026-12-09 — Make → model → variant: split BaT's coarse model pages

- BaT model pages lump variants and even different cars together: `lamborghini/aventador` held
  SV/SVJ/Ultimae plus a misfiled Countach LPI 800-4 and Sián, so one $2.5M Countach was the
  Aventador's median and nothing was searchable by variant. Aventador base now $387k (was $987k).
- `model_slug_rules` (534 rules, drafted per make group by Sonnet subagents, reviewed against
  titles and prices): title regex per BaT page → own model. Variant bar: 3+ sales and median
  25%+ away from the rest; misfiles move regardless. Sales carry the result in
  `auctions.model_slug / model_name / model_make` (trigger `trg_auctions_resolve_model`);
  `apply_model_slug_rules(from_id, to_id)` recomputes — run it in ~40k-id batches, a full pass
  exceeds the MCP's 2-minute statement timeout.
- **Every app read keys on `model_slug`, not `bat_model_slug`.** `clean_sales` uses it, so
  prices, indexes and the price model follow. `model_price_stats.parent_slug` links a variant to
  its BaT page; car page shows the family (`src/components/car/ModelFamily.tsx`) and a 3-level
  breadcrumb.
- `auctions.is_priced` = vehicle lot and stock; the car chart's dots, volume bars and lowest/top
  tiles read only priced sales. Stock filter now catches "re-creation(s)"/"replicas"/"clones"
  and no longer drops Jaguar's F-Type Project 7.
- Search (`src/lib/modelSearch.ts`, shared by palette and garage picker): accent-folded, ignores
  spaces/hyphens, one typo allowed on letter-only tokens of 4+ ("sion" → Sián). Numbers exact.
- Price panel toggles need 5+ sales with and without the attribute (was a 2% share).
- Index after the split: Market 91.75 (457 models), down from 97.14 — mix shift removed, not a
  bug. Price model refit: manual +10.4%, model year +0.85%/yr.
- Sián has no page: BaT has never sold one (bid to $2.35M, reserve not met). Model pages need a
  sold sale.

## 2026-12-09 — Stock-only prices and a hedonic price model

- Migration `supabase/migrations/20261209170000_price_model.sql` (already applied in production
  as `price_model`). `is_comparable_sale(title)` drops replicas/tributes, projects, modified
  cars (restomods, `-Style`, conversions, `X-Powered … <year>` engine swaps) and race cars:
  21,242 of 200,445 sold (10.6%). `clean_sales` view (anon has no access) now feeds
  `index_sales` and `model_price_stats`, so the index and every model price are stock-only.
- Index levels moved on cleaning: Market 101.00 → 97.14, Italian 128.93 → 99.29 (57 Ferrari
  "6-Speed Conversion" sales were inflating it), Blue Chip 125.84 → 114.50. Expected, not a bug.
- `refresh_price_model()` (pg_cron `refresh-price-model`, daily 04:25) fits log price on
  model x sale-year fixed effects + manual, one-owner, long-owned, no-reserve, foreign-spec,
  model year (`price_model_terms`), then a per-model mileage elasticity shrunk toward the global
  −0.19 (`model_price_drivers`). OLS runs in PL/pgSQL (`ols_solve`); variables use a `v_`
  prefix because bare names collide with CTE columns.
- Car page: `src/components/car/PriceModelPanel.tsx` replaces the invented "Value impact" card.
  Estimate = median x exp(Σ weight x (this car − model's mix)); opens at the median. Mileage
  control only when the model has ≥ 10 odometer readings; positive elasticities read as zero.
  Math in `src/lib/priceModel.ts` (+ tests); hooks `usePriceModelTerms` / `useModelDrivers`.
- Weights are associations, not causes (no-reserve −27% is seller selection). Condition,
  colour and title status are not in BaT's feed. Methodology has a "Price model" section; its
  Source paragraph now points at `collector_index_segments` (the old migration name was stale).

## 2026-12-09 — Drag measures, it no longer zooms

- Removed drag-to-zoom from `StockChart`. Dragging still measures the span and shows the change
  between the two months; releasing now leaves the window alone. The window is the range buttons'
  job, and nothing else in the app moved it, so a drag that silently rewrote the x-axis read as a
  glitch. The "Reset zoom" button, the double-click reset and the `zoomed` field on `ChartReadout`
  (read by nothing) are gone with it.

## 2026-12-09 — Live auctions are real

- **The LIVE and ENDING SOON tabs run on real data.** `https://bringatrailer.com/auctions/`
  server-renders every running listing into `var auctionsCurrentInitialData` — ~1,150 of them in
  one request, no key, no rate limit hit. `scripts/ingest/live.ts` full-syncs it into the new
  `live_auctions` table in ~3 seconds: upsert everything, then delete rows older than this run's
  `fetched_at` (those auctions ended). Hourly via `.github/workflows/live-auctions.yml`.
- **Why hourly, not every 30 minutes:** this repo is private, so Actions bills a minimum of a
  minute per run against 2,000 free minutes a month. Hourly ≈ 720; half-hourly ≈ 1,440, which
  leaves nothing for the daily ingest and CI. The UI quotes `fetched_at` ("Synced 02:00 PM") so
  an hour-old bid is labelled rather than passed off as live.
- The `listings-filter` POST route (what `daily.ts` uses) serves **completed** auctions only and
  is not an alternative. Its `sort` has a short allowlist ("td" works, "te"/"ending" 400) and
  `per_page` must be large — 3 returns HTTP 400, 60 works.
- **BaT runs non-car lots in the same feed**: signs, Recaro seats, luggage, a pinball machine, a
  horse-drawn Portland cutter, BBS wheels. Two guards, because `is_vehicle_lot` alone missed the
  cutter and the pinball machine: the ingest requires a `year` (BaT sets it on vehicles only —
  1,068 cars vs 68 lots on a full page, no misses), and `live_auctions.is_vehicle` is a generated
  column calling `is_vehicle_lot(title, null)` for the ones that do carry a year ("1968 Chevrolet
  Camaro Z/28 302 Engine"). The frontend reads `is_vehicle=true` only.
- `keyword_pages` in the payload is **numeric page IDs, not slugs**, so a live listing cannot be
  joined to `bat_model_slug` from it. `make` is derived from the listing URL slug against the
  makes in `model_price_stats`, longest slug first (Land Rover beats Land); 1,014 of 1,068
  matched. Linking a live auction to its model page is still open.
- `fetchKnownMakes` reads `model_price_stats`, not `auctions`: PostgREST caps a response at
  `max-rows`, so `select=make` from a 255k-row table returns 1,000 unordered rows — in practice
  three makes. That bug made 1,154 of 1,157 listings "unmatched" before it was found.
- `decodeEntities` in `scripts/ingest/bat.ts` gained `&#215;` (×) and `&#8243;` (″). BaT writes
  "4&#215;4" in titles, which rendered raw on the page.
- Live cards link out to BaT rather than opening a modal: bid count, bid history and comments are
  not in this feed, and the old modal was mock-only. The mock `Auction` type, the bid-history
  chart and the watch-heart are gone from `src/pages/LiveAuctions.tsx`.
- `thumbnailAt(url, width)` appends BaT's CDN `?w=` — the ingest stores the bare URL. Originals
  are ~250 KB 2,000px JPEGs; a grid of 120 was 30 MB of pictures drawn at 300px.
- Migration note: `20261209160000_live_auctions.sql` is the full definition, but production got
  it as two applied migrations (`live_auctions`, then `live_auctions_is_vehicle`) because the
  generated column was added after the first apply. End state matches the file.
- Playwright reuses a dev server already on :8080. A local server started with
  `VITE_DEV_AUTH_BYPASS=1` makes three auth tests fail; stop it before trusting a run.

## 2026-12-09 — Index family (8 segments), monthly-safe ranges, screener sort, drag layout

- **One index method, in Postgres, for every segment.** New migration
  `20261209150000_index_segments.sql` (applied, version recorded). `index_sales` is the one
  sales base: sold vehicle lots (`is_vehicle_lot`) of collector cars (new `is_collector_car`,
  the SQL twin of `carContext.isCollectorCar` — motorcycle/boat/heavy makes, plus the bike
  lines of Honda, Suzuki, Triumph and BMW). `index_segment_members` maps each slug to
  `Market`, its country, and one price tier. `collector_index_segments` chains all nine with
  the headline's method; `collector_car_index` is now a **plain view** over its `Market` rows,
  same columns and grants, so the frontend and `/methodology` were unaffected. The old
  `refresh-collector-car-index` cron job is unscheduled; `refresh-collector-index-segments`
  replaces it at `12 * * * *`.
- Constituent floor is 10 for `Market`, **6 for segments** (a segment is a smaller basket by
  construction; 10 left Italian and Blue Chip unpublished in a fifth of months).
- Live levels, Dec 2026: Italian 128.93 (+28.9% since 2020), Blue Chip 125.84 (+25.8%),
  Core 118.70, German 108.31, Market 101.00, American 92.08, Japanese 91.12, British 87.23,
  Attainable 80.60 (−19.4%). Unpublished months: Blue Chip 8, Italian 2, rest 0.
- **A $1M+ index is not possible on this data** and was rejected after measuring: 22 models and
  123 sales in twelve years clear $1M; even a $250k floor publishes 19 of 83 months. Don't
  re-propose it without more sources than BaT.
- Headline moved only slightly (528 → 503 constituents for Dec 2026, 100.96 → 101.00): the
  change is that trailers, parts and Harleys are no longer priced as collector cars.
  `/methodology` → Data now says so.
- `marketIndexes.ts` is **no longer an index builder** — `buildIndex`/`buildMarketIndexes`/
  `MarketIndex`/`INDEX_MIN_SALES_12M` are gone with their tests. The file is now only the
  make→country table that `carContext.countryOf` reads; `index_make_country` is its SQL twin,
  so add a make to both. New `src/lib/indexSegments.ts` owns segment metadata and row mapping.
- `MarketIndexes.tsx` reads `useIndexSegments()` and deliberately **omits the `Market` row** —
  it is the hero panel. Pins are keyed by segment key now ("German"), not the old display name
  ("German Cars Index"), so existing `pinnedIndexes` prefs silently stop matching. Harmless.
- **1M is gone from `CHART_RANGES`.** Every series here is monthly, so a 1M window held two
  points and drew one straight segment. 3M is the shortest; `ChartBody` takes `showDots` and
  marks each observation at or below `SPARSE_POINTS` (8), so 3M reads as four readings.
  `WatchlistsPanel`'s own chips lost 1M too.
- Screener sorting already existed; it was undiscoverable. `group` moved from the sort button to
  the `<th>`, so hovering anywhere in a header cell reveals the caret, and the cell carries
  `cursor-pointer` and a title. The active-column-only caret at rest is unchanged.
- Customize sheet: rows drag by a grip, using native HTML5 DnD (no dependency). New
  `reorderPanel(order, from, to)` in `dashboardLayout.ts` moves rather than swaps — a sequence
  of swaps does not leave passed-over rows in order. The up/down buttons stay as the keyboard
  path; drag is pointer-only and was verified visually, not by a synthetic-event test.
- **BaT live auctions are feasible and free** (not built yet): `https://bringatrailer.com/auctions/`
  embeds `var auctionsCurrentInitialData` with **1,169 active listings** in one request — title,
  year, `current_bid`, `timestamp_end`, `noreserve`, thumbnail, url, country, `keyword_pages`
  (the model slug, so they link into our model pages) and `pusher` (BaT's live-bid channel).
  The `listings-filter` POST route only serves completed auctions (`sort` has a short allowlist;
  `per_page` must be large, 3 returns HTTP 400). The Old Cars Data MCP also has live data but
  caps the free tier at 20 rows and is a desktop connector, not something Vercel can call.
- To review the dashboard locally without signing in, add `VITE_DEV_AUTH_BYPASS=1` to the
  gitignored `.env.local` — but **stop that dev server before running Playwright**, which reuses
  a server already on :8080 and then fails three auth tests. Not left enabled.

## 2026-12-09 — Per-user tables live; Ford GT back; non-vehicle lots out of prices

- Applied to production: `20261209120000_user_preferences.sql` (recorded version matches) and
  `20261209130000_auctions_snapshot_index.sql` (run alone via execute_sql with `concurrently`, so
  not in schema_migrations; index valid and used). RLS proven with two fake `auth.uid()`s in a
  rolled-back transaction: each sees only own rows, cross-user update/delete hit 0 rows, insert or
  upsert as another user is 42501, anon is 42501. Advisors: nothing new beyond "unused index" on
  the fresh index.
- `src/lib/preferences.ts`: the first remote read for a user with no rows copies pre-migration
  localStorage prefs, watchlists and garage up, then clears the local key, so local-mode users
  are not re-onboarded. `src/lib/watchlist.ts` records which user the local default list mirrors
  (`borsa.watchlist.owner.v1`) and never merges one account's list into another's.
- Ford GT "+2686%" was a $43,000 JIMGLO enclosed trailer BaT filed under the 2nd-gen GT, alone in
  its rolling window. Same class of junk hid the F40 (8 of 9 "sales" were manuals, wheels, a hood,
  a sign, kids' rides) and the 300SL (replicas and "Gullwing-Style" SLK/230CE stretched it to
  1954-2001, past the 25-year umbrella cut). Fix in data: `public.is_vehicle_lot(title, slug)` +
  rebuilt `model_price_stats` with `monthly_count` (`20261209140000_...vehicle_lots.sql`, applied,
  version recorded). The view was redefined once more after the first apply (percentile year range
  dropped: it un-hid the `mercedes-benz/amg` umbrella); the file is the live definition.
- `src/lib/relevance.ts`: rank by 12-month dollar volume (log), not lot count; movers need 12+
  sales a year (was 24) and 5+ sales behind each endpoint median (`MIN_ENDPOINT_SALES`, matches the
  index's 5+ rule; 3 let RS-vs-base GT3 mix shifts through). Real data: Ford GT 1st gen ranks #2 in
  default lists, 2nd gen #6; GT 1st gen is +39% 1Y (eligible), +71% 5Y (#4 gainer). 300SL, F40,
  Carrera GT, P1 are listable; too thin for movers by design.
- `collector_car_index` does not use `is_vehicle_lot` yet.
- CI flake (Cmd+K smoke test, ~1 run in 15): Radix marks a dialog the top dismissable layer one
  re-render after it mounts and focuses its input, and ignores Escape until then. The test now
  presses Escape until the dialog is gone (Escape is idempotent). 200/200 locally, was 3/40.
  Its sibling pressed Ctrl+K before RequireAuth had mounted TopNav (the listener's home); both now
  use `openPalette()` in `tests/smoke.spec.ts`, which presses only while no dialog is mounted.

## 2026-12-09 — UI overhaul, wave 3 (PR #3)

- Default lists exclude motorcycles and work trucks and drop umbrella slugs (`src/lib/relevance.ts`);
  mover moves are capped; skeletons while sales history loads.
- Dashboard: screener columns, calmer heat map, window chip, Cmd+K palette, pinned indexes,
  personalised watchlist. TopNav fits at 375px; AppLayout side panel stacks below `lg`.
- Market snapshot is instant (sold count from model stats). Migration
  `20261209130000_auctions_snapshot_index.sql` is written but NOT applied, like
  `20261209120000_user_preferences.sql`.

## 2026-12-09 — UI overhaul, waves 1–2 (branch feat/ui-overhaul, PR #3)

- Spec, reference table (29 sites + browser visual study) and running progress log:
  `docs/plans/ui-overhaul.md`. Built by an Opus-reviews/Sonnet-writes loop (`ui-overhaul-loop.md`).
- Charts: one `StockChart` (`src/components/charts/`) behind index, car, brand, compare, landing hero
  and methodology (`IndexStockChart`). Time axis (`src/lib/timeAxis.ts`), crosshair pills,
  drag-to-measure/zoom, `volume`, `markers`, `compact`. Recharts `accessibilityLayer` is OFF (it put
  tabIndex on the svg = the blue box); the wrapper owns keyboard focus. `RangeKey` is now
  1M|3M|6M|YTD|1Y|3Y|5Y|All; `monthsIn(key, now)`; `changeBetween` added — keep every % on
  `changeOver`/`changeBetween`.
- Relevance: `src/lib/relevance.ts` (liquidity ranking, `isMoverEligible`: 24+ sales, real window
  start, sanity cap). `MIN_SALES_FOR_RANKING` = 24. `MarketModel.observed[]` marks carried-forward
  months. `src/lib/carContext.ts` (era/segment/country/describe) and `MakeMark` monograms.
- Per-user data: migration `20261209120000_user_preferences.sql` (user_preferences,
  user_watchlists, user_garage; RLS, authenticated only) is written but NOT applied. Until it is,
  `src/lib/preferences.ts` falls back to localStorage (`borsa.prefs.v1` …). Default watchlist stays
  in `borsa.watchlist.v1` in local mode.
- Onboarding at `/welcome`; `RequireAuth` redirects when `onboardedAt` is null (fails open).
  Settings → Preferences edits answers, default range, density. Garage rewritten on real data
  (`src/lib/garageMath.ts`); market value labelled "not an appraisal".
- Car page: stat strip (`StatStrip`), individual sales as dots, volume bars, from the new 5-year
  `src/lib/salesQueries.ts` (pages up to 5000 rows; takes several seconds on busy models).
  Brand page: real stats, relevance-ranked table, percent chart; `brandMeta` no longer read.
- Logo per optical size (16/24/32/48/64 grids), regenerated favicons. Landing rebuilt as one
  narrative with a rich footer; Methodology left the nav ("How the index works") + `AppFooter`.
- Dev-only `VITE_DEV_AUTH_BYPASS=1` (in gitignored `.env.local`) renders app routes signed out for
  local visual review; guarded by `import.meta.env.DEV`; Playwright pins it to 0. `/settings`
  crashes under the bypass (Profile assumes a session).
- Smoke tests: signed-in tests must stub the three `user_*` tables (PGRST205) and mark onboarded,
  or the user lands on `/welcome`.

## 2026-12-09 — Social and email-code sign-in, settings page

- Passwords removed. `/login` offers Google and GitHub first; a 6-digit email code sits under
  "Other ways to sign in". Microsoft dropped: Entra's signup loop blocked creating the app.
- Provider config (2026-12-09): Google OAuth client in GCP project `borsa-auto` (published to production);
  GitHub OAuth App "Borsa Auto" under bdmilar20; Supabase auth email goes through Resend SMTP
  (`notifications@borsaauto.com`, sending-only key `supabase-auth-smtp`). Redirect allow-list covers
  prod, `borsa-auto-*-bdmilar20s-projects.vercel.app` previews and localhost. Google's chooser says
  "continue to <ref>.supabase.co" until a Supabase custom domain (paid) is added. Buttons render only for providers that
  `GET /auth/v1/settings` reports enabled (`src/lib/authProviders.ts`), so an unconfigured
  provider never shows. Apple skipped ($99/yr developer fee); SMS skipped (per-message cost,
  SIM-swap risk).
- supabase-js uses `flowType: "pkce"`. OAuth returns to `/auth/callback?next=`; `safeNext`
  rejects off-site targets.
- `RequireAuth` shows `MfaChallenge` when the account has a verified TOTP factor and the session
  is aal1. Note `getAuthenticatorAssuranceLevel` calls `GET /auth/v1/user`; tests stub it and
  use a JWT-shaped fake token.
- `/settings`: name, linked sign-in methods (link/unlink needs "manual linking" on in the
  dashboard), TOTP setup, sign out everywhere, delete account via `delete_own_account()`
  (migration 20261209060155, applied; security definer, refuses aal1 when MFA is on).

## 2026-12-09 — Login replaces the waitlist; landing shows the live index

- Merged `claude/brand-refresh-bfd108` (brand + wide-screen layout) into this branch; conflicts
  in the dashboard/car/brand pages resolved by keeping the live-data versions and reapplying
  the responsive grid classes.
- App: Supabase email + password auth. `src/lib/auth.tsx` (provider), `src/lib/useAuth.ts`,
  `src/components/auth/{RequireAuth,AuthShell}.tsx`, `src/pages/{Login,UpdatePassword}.tsx`,
  account menu in `TopNav`. `/methodology` stays public for the landing site's links.
- Landing: waitlist form, `Access` and `lib/waitlist.ts` deleted. New `IndexPreview` (live
  index chart, hand-drawn SVG, reads `useCollectorIndex`) and `GetStarted`; header/hero CTAs go
  to the app's `/login`. Feature copy rewritten to describe only what exists. Privacy and Terms
  updated for accounts. `public/product-preview.png` re-shot from the live dashboard.
- Smoke tests seed a fake session in `sb-supabase-auth-token`; a signed-out test covers the
  redirect and sign-in round trip.
- Needs dashboard setup (not in code): Auth URL config and custom SMTP, see docs/PROJECT.md → Auth.
- Port 8080 is often held by another worktree's dev server; Playwright then reuses it and tests
  old code. Run with `PLAYWRIGHT_PORT=8093` when that happens.

## 2026-12-09 — App layout fills wide screens

- `AppLayout` dropped the `max-w-[1400px]` column; it now fills the viewport (2560px ceiling),
  with responsive side padding and a right rail that widens at 2xl and 2200px.
- Market movers rank up to 6. The 5th and 6th appear as extra columns at a viewport width of
  1800px and 2200px (`display:none` below, so they aren't focusable). Index cards are 2 columns,
  then 4 from `lg`. The brand-page model grid and the car-page similar-cars grid add columns as
  the window grows. Car and brand charts get taller at 2xl.
- Breakpoints are viewport widths, not container widths (no container-query plugin), so they
  assume the 300–380px right rail is present.

## 2026-12-09 — Ship brand Direction A (Terminal) with the Twill mark

- App and landing now use Direction A from `docs/brand/`: true-black ground, radius 0, Geist
  for UI/headlines, Geist Mono for figures, labels, buttons and the wordmark. Owner picked the
  A3 Twill mark (4x4 woven grid, `docs/brand/directions/a-terminal-mark-twill.svg`).
- `src/components/brand/BrandLogo.tsx` draws the mark from geometry; `variant="small"` flattens
  stripes to 40% grey for 16–20px use (the favicon uses it). Wordmark is live text, uppercase
  via CSS, so the DOM text stays "Borsa Auto" (the smoke test matches on it).
- Tokens in `src/index.css`; `--radius` is 0 and `tailwind.config.ts` maps `rounded`, `xl`,
  `2xl` to it, so hand-written rounded corners go square without touching pages.
  `rounded-full` still rounds. `.font-display` is now Geist 500, not Instrument Serif;
  `.section-label` and `.hero-number*` are Geist Mono.
- Regenerated `public/favicon.svg`, `favicon.ico`, `brand/mark-{dark,light}.svg` and
  `product-preview.png` (dashboard, 1440x900 @1.5).
- Running `dev` and `dev:landing` together can break the landing with "Invalid hook call"
  (shared Vite dep cache). Restart the landing server.

## 2026-12-08 — Headline collector car index and /methodology

- Migration `supabase/migrations/20261209030157_collector_car_index.sql`: materialized view
  `collector_car_index` + pg_cron refresh at :12.
  Chained, sales-weighted geometric mean of per-model rolling 3-month median relatives,
  100 = Jan 2020; thresholds are per-model/per-month rules, not tied to row counts. ~0.5 s on
  36k sold rows; tested read-only against production with a plain SELECT.
- Before it is applied the dashboard hero shows "The index is unavailable right now." (the
  query 404s); nothing else breaks.
- `src/lib/collectorIndex.ts` mirrors the SQL `params` CTE in `INDEX_PARAMS`; the methodology
  page quotes those values, so change both together.
- `HeadlineIndex.tsx` is the dashboard hero above movers; change via `changeOver`. New
  `/methodology` route and nav item. Regional `MarketIndexes` cards are unchanged and use a
  different (client-side, fixed 5-year) method; the methodology page covers only the headline.
- Smoke tests stub `collector_car_index`; 2 new page tests, 3 unit tests.

- Applied to production 2026-12-08 as version `20261209030157`; 84 monthly points from 2020-01,
  all published at ~46k loaded auctions.

## 2026-12-08 — Dashboard, car and brand pages read live BaT data

- New materialized view `model_price_stats` (migration `20261209024200_model_price_stats.sql`):
  per-model 60-month rolling 3-month median USD price, refreshed hourly by pg_cron. A plain
  view took ~1s at 8.5k rows and would time out for anon at 278k. Applied to production as
  version `20261209024200` (from the parent session; auto-mode blocks `apply_migration` in
  side sessions). It is **not** `model_market_stats`: that name is an older August taxonomy
  view keyed on `auctions.model_id`, which the BaT ingest never sets. Leave it alone.
- Models with only one month of sales (common while the backfill loads) get a "needs two
  months" message instead of a chart, and are left out of brand averages.
- `src/lib/marketModel.ts` (types, `fillHistory`, `alignedChartRows`, `quantile`),
  `src/lib/auctionsQueries.ts` (queries + React Query hooks), `src/lib/marketIndexes.ts`
  (sales-weighted rebased indexes by region). Pure modules are split from the Supabase client
  so vitest can import them without env vars.
- Car route is now `/car/:make/:model` and the id is the BaT slug, so existing
  `/car/${car.id}` links work unchanged. Old mock ids in localStorage watchlists drop out.
- Removed fabricated content with no data behind it: chart annotations, sentiment,
  descriptions, brand insight copy, placeholder index anchors, hardcoded snapshot stats and
  value band. Cost-of-ownership and value-impact cards stay, labelled illustrative.
- Movers require 12+ sales in 12 months; indexes need a full 60-month history and 6+ recent
  sales. Screener renders 50 rows at a time, heat map the top 16 makes, brand chart the top 6.
- Smoke tests stub `model_price_stats` and Content-Range counts; 2 new page tests.

## 2026-12-08 — Daily ingest, CI, README

- `scripts/ingest/daily.ts` reads the unfiltered results feed back `--days` (default 3), skips
  stored URLs, and fetches each new listing page to find its model page link so naming matches
  the backfill. One day ≈ 200 listings ≈ 4.5 minutes. Rows with no model link get make/model
  from the URL-slug trigger.
- `.github/workflows/ingest.yml` runs it daily at 06:17 UTC and needs repo secrets
  `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (not set yet; owner adds them). It also keeps the
  free Supabase project from auto-pausing.
- `.github/workflows/ci.yml`: typecheck, tests, lint of owned dirs (generated shadcn still fails
  full lint), both builds, Playwright.
- Replaced the Lovable README; added `.env.example`. Removed stale `bun.lock*`. Vercel
  picks bun when `bun.lockb` exists, so production installs now use npm with `package-lock.json`.
  Both builds verified locally with npm.

## 2026-12-08 — Real typecheck; ingest uses the new secret key

- `npx tsc --noEmit` checked nothing (root tsconfig is references only). New `npm run typecheck`
  runs `tsc -b`; the Stop hook and AGENTS.md use it. `*.tsbuildinfo` is gitignored.
- Fixed the 4 errors it surfaced: `windowOf` in `marketMetrics.ts` is now generic (it was
  called with string month labels), and `tsconfig.app.json` lib is ES2021 for `replaceAll` in
  the waitlist API, which the app project typechecks through its test.
- Ingest reads `SUPABASE_SECRET_KEY` (`sb_secret_`, not the legacy service_role JWT, which
  Supabase retires in early 2027) and sends it only in the `apikey` header. Scripts load
  `.env` then `.env.local`.
- Verified: typecheck clean, 22 unit tests, 4/4 Playwright smoke tests, touched-file lint.

## 2026-12-08 — BaT backfill ingest and shared agent instructions

- New `scripts/ingest/` (Node 26 runs the .ts files directly, no build step): `backfill.ts`
  walks all ~2,350 BaT model pages; `load.ts` loads a `--dry-run` NDJSON file; `bat.ts` holds
  parsing, covered by `bat.test.ts` (vitest now also includes `scripts/**/*.test.ts`).
- Model IDs must come from each model page's embedded `base_filter`. The alert-bell IDs on
  `/models/` are post IDs and silently return zero listings for many models.
- `listings-filter` rejects `per_page` > 60 and stops at ~10k items per query. Models over the
  cap are listed at the end of a backfill run.
- Migration `20261209020636_prepare_auctions_for_bat_backfill` deleted all 286 Apify rows
  (owner approved), added `title`, `outcome`, `bat_listing_id`, `bat_model_slug`, dropped
  `raw_payload` and the duplicate `auctions_url_key` index, added model/date indexes.
- Instructions moved to `AGENTS.md` (read by Codex, Gemini, Cursor, Buzz); `CLAUDE.md` imports
  it and keeps only Claude-specific notes. `.gemini/settings.json` points Gemini CLI at it.

## 2026-12-08 — Retire the Apify → Make pipeline

- Deleted Make scenario `5342118` and its webhook `2479090` (12 undelivered payloads discarded).
  The pipeline had written nothing since 2026-08-13; `auctions` holds 286 rows.
- Apify schedules/tasks still need deleting by hand in the Apify console; the MCP can't.
- Tested BaT's `listings-filter` endpoint as the free replacement: 278k completed auctions,
  but every query caps at ~10k items, so backfill must walk model pages. Details in
  `docs/PROJECT.md` → Data pipeline.
- Old Cars Data free tier re-verified live: a 50-row query returns only the 20 newest auctions.

## 2026-10-09 — Waitlist email notifications live and verified

- Deployed `5f68c4b` to both Vercel production projects. The live landing endpoint rejects
  unsigned requests, and Resend reports all three sending-domain DNS records verified.
- Enabled Supabase job `borsa-waitlist-notifications`. A labeled submission through the live
  browser form successfully saved, queued, and delivered to `bdmilar05@gmail.com`; Braeden
  confirmed receipt. Resend message ID: `01a11ed7-c8a3-73f1-b175-05f4a0404e12`.
- Removed only that test waitlist row and its dependent outbox entry. Actual response count
  is 0. Automatic delivery remains enabled; usual dispatch is within one minute.
- Prior validation remains current: 10 unit tests, typecheck, touched-file lint, landing build,
  and 4 browser smoke tests passed. Full lint retains the documented generated-UI debt.

## 2026-10-06 — Deliver waitlist responses by email

- Connected the existing free Resend resource `borsa-waitlist-notifications` only to the
  landing project's Production environment. Recipient is `bdmilar05@gmail.com`; sender is
  `notifications@borsaauto.com`. Added Resend's DKIM, SPF and return-path MX records at Hostinger.
- New waitlist INSERTs atomically create a private notification outbox entry. A Supabase
  job sends one queued email per minute, with bounded retries and Resend idempotency keys.
  The job was initially disabled until deployment and email verification; enabled October 9.
- `/api/waitlist-notification` validates timestamped HMAC signatures from Supabase and emails
  all answers as plain text. Secrets live in Vercel and Supabase Vault. Removed the unfinished
  browser-triggered email draft; the form still posts directly to Supabase.
- Supabase's managed pg_net table privileges cannot be changed by postgres here (GRANT/REVOKE
  reported success but had no effect). The final worker signs each request instead of putting
  a reusable credential into pg_net headers. The net schema is not exposed through the REST API.
- API paths are excluded from the SPA fallback. Both Vercel projects build the route, but only
  the landing project's Production environment has notification credentials.
- Verified: nine notification tests, TypeScript (including the API separately), touched-file
  lint, landing build, four Playwright smoke tests, and rolled-back database trigger/dispatch/
  receipt checks. Full lint retains existing generated-UI issues (16 errors, 7 warnings).

## 2026-10-06 — Remove the landing footer contact email

- Removed the Contact column and `hello@borsaauto.com` link from `SiteFooter.tsx`; the remaining
  Product and Legal links use a two-column grid. Legal-page contact details are unchanged.
- Braeden requested new waitlist-response notifications at `bdmilar05@gmail.com` and a count of
  existing submissions. Supabase was `INACTIVE`; restored it to `ACTIVE_HEALTHY`, then verified
  `select count(*) from public.waitlist` returns 0. No test submissions were inserted.
- Resend's free Vercel Marketplace plan was selected for notifications. Provisioning is blocked
  on the account owner's acceptance of Resend terms; no email integration has been installed yet.
- Verified: typecheck, edited-file ESLint, landing build, and 4/4 Playwright smoke tests pass.
  Full-repo lint still reports the same generated-UI debt (16 errors and 7 warnings).
- Footer change committed as `bc867bf` and deployed successfully to production. Browser-verified
  that the live footer now contains only Product and Legal link columns.

## 2026-10-06 — Approved landing copy refresh and branding release

- Applied the approved headline and opening paragraph in `Hero.tsx`, three feature titles and
  the product heading in `Product.tsx`, and the audience heading in `Audiences.tsx`.
- Simplified the role question, enthusiast description, and comments label in `WaitlistForm.tsx`
  and `lib/waitlist.ts`. Form values, submission behavior, and the "Request access" CTA are unchanged.
- Braeden confirmed the landing page describes the intended product while it is being built;
  do not rewrite it as a description of only the current demo's implemented features.
- The favicon was implemented in `a04fb03` but had never reached `main`. Verified the live HTML
  had no SVG icon link and `/favicon.svg` returned the SPA HTML fallback. This release includes
  that existing branding commit alongside the copy changes.
- Verified: typecheck, landing and app builds, edited-file ESLint, 4/4 Playwright smoke tests,
  and a browser check of the built landing page. Full-repo ESLint reports existing generated-UI
  debt (16 errors and 7 warnings), with none in the edited files.
- The interest form posts to `public.waitlist`; the repository has no email notification or
  confirmation-email integration for these submissions.

## 2026-09-16 — Direction 3 brand mark implemented

- Selected the Valuation Stamp logo exploration and redrew its open frame, diagonal, and BA
  letterforms as vector paths in `src/components/brand/BrandLogo.tsx`. The component exports a
  standalone mark, text-only wordmark, and horizontal/stacked lockups using Instrument Serif.
- Replaced the app's Gauge nav mark and the landing site's separate wordmark with the shared
  lockup (`TopNav.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`). Deleted the old landing `Wordmark.tsx`.
- New transparent light/dark SVG marks live in `public/brand/`; `public/favicon.svg` and
  `public/favicon.ico` are the matching dark-square favicon. Both HTML entry points declare the
  SVG favicon. Keep the React/SVG/ICO geometry in sync if the mark changes.
- `playwright.config.ts` accepts `PLAYWRIGHT_PORT` because an unrelated local site was already
  listening on default port 8080. `tests/smoke.spec.ts` now asserts the nav SVG and favicon link.
- Verified: typecheck clean; touched-file ESLint clean; app and landing builds clean; 4/4
  Playwright smoke tests pass on port 8093. Full-repo lint still has pre-existing generated
  shadcn/UI errors. Visually checked both headers and the favicon at 512, 32, and 16 pixels.
- Committed on `docs/borsaauto-domain-live` alongside the earlier domain documentation; this
  branch is separate from `main`, so pushing it does not deploy the logo to production.

## 2026-09-02 — borsaauto.com is live on the landing site

Braeden bought `borsaauto.com` (registrar: **Hostinger**) and pointed it at
`borsa-auto-landing-page`. No code changed this turn — docs only.

- **Canonical URL is now `https://www.borsaauto.com`.** The apex 308-redirects to `www`, not the
  other way round. Use the www form in copy, links, OG tags and anything shown to users.
  `borsa-auto-landing-page.vercel.app` still resolves and is not going away.
- **DNS is managed at Hostinger, not Vercel.** The zone stays on Hostinger's default nameservers
  (`orbit`/`horizon.dns-parking.com`); Vercel nameservers were deliberately not used, so DNS edits
  happen in hPanel. Live records, both TTL 14400:
  - `A @ → 216.198.79.1` (the newer Vercel range — **not** the legacy `76.76.21.21`)
  - `CNAME www → 1755957e5be42506.vercel-dns-017.com`
  The old parking record (`A @ → 2.57.91.91`) is gone. There are no MX or TXT records, so adding
  email later needs a zone from scratch. No CAA records, so cert issuance is unblocked.
- Let's Encrypt cert issued 2026-09-02, valid to 2026-12-01, auto-renewing. Verified end to end:
  apex, www and plain-HTTP all reach the landing build over HTTPS with a 200.
- **The dashboard app is still only on `borsa-auto.vercel.app`.** `app.borsaauto.com` was discussed
  and NOT set up — it needs a Vercel domain add on the `borsa-auto` project plus one CNAME in
  hPanel.

Two traps this turn hit, both worth knowing before debugging a domain here again:

- **The Vercel MCP `get_project` `domains` field only lists *verified* domains.** Pending and
  misconfigured ones are invisible in it. An empty-looking list is NOT evidence that a domain was
  never added — check the dashboard before concluding that.
- **The domain was first added to Vercel misspelled** (`borsauato.com`, `a`/`u` transposed — an
  unregistered domain). Symptoms were *Invalid Configuration* on every row in the dashboard while
  `dig` showed the real domain's DNS as perfect, plus `X-Vercel-Error: DEPLOYMENT_NOT_FOUND` at the
  edge. If that pair of symptoms shows up again, `whois` the exact string in the dashboard before
  touching any DNS. The apex IP is universal and the `vercel-dns-017` CNAME hash is project-scoped,
  not domain-scoped, which is why the records copied off the typo'd screen were still correct.
- There is **no Hostinger MCP connector**, and the Vercel MCP has no add-domain tool (only
  buy/quote/availability). Both halves of a domain change are manual dashboard work.

## 2026-08-15 — Hero repositioned, Thesis deleted, buy/sell section added

Second turn of the repositioning. Braeden called the hero and Thesis copy corny and buyer-only.

- **`Thesis.tsx` is deleted**, not disabled. That removes the `[REPLACE ME]` founder-quote
  placeholder that had been blocking a public link, so **that follow-up is now closed** — don't go
  looking for it. Nav and footer links to `#thesis` were repointed at the new `#who`.
- **Hero headline is now "Institutional financial data / for a new market."** The headline no
  longer contains the word "cars", so the sub-hero paragraph is load-bearing: its first sentence is
  the only thing above the fold identifying the market. There's a comment on it saying so. Don't
  trim that paragraph without moving the identification somewhere else.
- **New `Audiences.tsx` (`#who`)** replaces Thesis in the page order: Hero, MarqueTicker, Product,
  Audiences, Access. Two columns, "Buy side" and "Sell side", four use cases each. **Dealers are
  listed under both on purpose** — sourcing stock and pricing held inventory are two different jobs
  on the same dataset, and Braeden flagged the small-dealer case specifically. It reuses Product's
  `gap-px bg-border` hairline grid so the two sections read as one system.
- CTA text is now "Request access" in all three places (header, hero, form button).
- **The Product feature cards, Access copy and footer tagline were rewritten too**, in the same
  register: shorter, no em dashes, no "actually/genuinely" intensifiers. Card titles are now
  "Every live auction on one tape", "See where a model has traded", "Build a comp set that holds
  up", "Track what you own or hold". The section heading "A terminal for a market that never had
  one." was kept deliberately — it is the strongest line on the site.
- Verified: tsc clean, lint clean on all touched files, 4/4 Playwright, landing build clean, DOM
  read confirms 4 sections and both cards. Deleting a component while `dev:landing` is running
  leaves "Thesis is not defined" HMR errors in the console buffer that survive a reload; they are
  stale, not live.
- **Merged to `main` (fast-forward, `87f7580`) and pushed. This deployed the landing site to
  production.**
- **The landing site HAS had its own Vercel project since 2026-08-07: `borsa-auto-landing-page`
  (`prj_x8b2Cveu8wwY9BNfjUkNQAdF8nEF`), live at https://borsa-auto-landing-page.vercel.app.** Both
  Vercel projects build from this one repo and both deploy on push to `main` — `borsa-auto` →
  `dist` (the app), `borsa-auto-landing-page` → `dist-landing`. **A push to `main` is a production
  deploy of the public marketing site.** Treat it accordingly.
- The 2026-08-05 entry below says the landing site is undeployed and needs a Vercel project. That
  was true when written and is now wrong; it was created two days later. Don't act on it.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set on the landing project — verified by
  finding the project URL inlined in the deployed bundle. The live waitlist form writes real rows.
- No public deployment protection: the site is reachable anonymously.

## 2026-08-15 — Waitlist intake asks which side of the market you're on

Braeden is repositioning the landing site before buying the domain: the copy is written at buyers
only, and the real audience is two-sided (owners/collectors and buyers on one side, private
sellers and dealers/consignors on the other). A small used-car dealer pricing inventory and
sourcing stock is an explicit target. This turn shipped the **form and database half**; the copy
rewrite was delivered as a proposal, not applied.

- **Migration `waitlist_segmentation_fields`** adds `role`, `company`, `holdings`, `interests`
  (`text[]`), `marques` to `public.waitlist`, each with a CHECK constraint enumerating the legal
  values. **The constraints are the only real guard** — the anon INSERT policy is
  `with check (true)`, so anyone with the anon key can POST arbitrary columns. Adding a form
  option means writing a migration, not just editing the array in `waitlist.ts`.
- **All new columns are nullable on purpose.** A stale cached bundle that omits them must still
  be able to sign someone up.
- `src/landing/lib/waitlist.ts` now exports `ROLES`, `INTERESTS`, `HOLDINGS` as the single source
  of truth for both the rendered form and the DB values. Only name, email and role are required;
  everything else is optional, so the segmentation questions can't cost a signup.
- **`company` is only sent for trade roles** (`dealer`/`broker`/`institution`) and is dropped if
  the role changes after typing — otherwise a business name typed under "Dealer" would be stored
  against a private collector.
- **The honeypot field was renamed `company` → `website`.** `company` is a real question now;
  leaving the honeypot on that name would have made every dealer who filled it in look like a bot
  and get silently discarded.
- Choice controls are real radio/checkbox inputs styled via **`has-[:checked]` on the `<label>`**,
  not `peer-checked`. `peer` only reaches siblings, which forces `display: contents` on the label,
  and a contents-display label doesn't reliably carry its text to the input as an accessible name.
  Tailwind is 3.4.17, so `has-[]` is available.
- **`waitlist_email_unique` (a bare unique index on `lower(email)`) already existed** and was not
  added this turn. It does not appear in `pg_constraint` — only `pg_indexes` — so checking
  constraints alone makes the duplicate-email path look like dead code. It isn't.
- Verified end to end against the live table: a dealer submission wrote `role`, `company`,
  `holdings`, `interests` and `marques` correctly, and the test row was deleted (table back to 0
  rows). Missing role blocks submit with "Pick the one that fits best." tsc clean, lint clean on
  both touched files, 4/4 Playwright, landing build clean.
- Browser-pane screenshots come back black in this session (pane hidden), so verification was
  DOM- and database-level rather than visual. Worth an eyeball pass before deploy.
- **Still open:** the copy rewrite (proposed, not applied), the `[REPLACE ME]` founder quote in
  `Thesis.tsx`, and `CONTACT_EMAIL` still pointing at the unbought `borsaauto.com`.

## 2026-08-05 — Interactivity pass: one time range, watchlists, filters, compare

Braeden asked for a UX/interactivity overhaul benchmarked against Robinhood and the terminal
tools. Six items, all landed. The unifying change is that **nothing on the dashboard picks its
own time window any more.**

- **`src/lib/marketMetrics.ts` (new) is the single source of truth for windows.** `RangeKey`
  (3M/6M/1Y/3Y/5Y), `windowOf`, `changeOver`, `toPercentChange`, `sharedDomain`, and the
  `formatUsd`/`formatPct` formatters. **`windowOf` returns `months + 1` points on purpose** —
  measuring three months of change needs four monthly points. Do not "simplify" that.
- **`Car.change3mo/6mo/1yr` are now derived from `priceHistory`**, not literals. `mockData.ts`
  defines `carSeeds: CarSeed[]` (the `Car` type minus the change fields) and maps them through
  `changeOver`. This is the fix the old warning comment in `generateStoryHistory` asked for; that
  comment is updated, not removed. **Never hand-write a change value again** — it will disagree
  with the chart drawn next to it.
- **`heatMapData` was deleted from `mockData.ts`.** It was a second hand-written table of
  per-make changes that disagreed with `cars` and spelled Mercedes-Benz as "Mercedes". The heat
  map aggregates `cars` by make (volume-weighted) and so answers to the range selector.
- **Two real bugs found while looking:** `MarketMovers` was `cars.slice(0, 4)` — the first four
  array entries, not a ranking, so it omitted the actual leaders. It now ranks by absolute change
  over the window. And `DashboardHeatMap`'s `getColor` had four buckets, collapsing everything
  above +15% into one shade; it is a continuous scale re-normalised to the largest move on
  screen, with a legend, laid out as a gap-free slice-and-dice treemap.
- **Watchlist is real and persists.** `src/lib/watchlist.ts` is a module-level store on
  `useSyncExternalStore` backed by localStorage — deliberately *not* a hook with its own state,
  because the screener star, the sidebar rail and the car page button must show the same list.
  `usePersistentState` covers the range selector and screener filters (not the text filter — a
  restored query reads as an empty table).
- **Screener** gained make/price/direction/text filters, a compare checkbox column, sticky header
  (`top-14`, under the fixed nav — note the table container must NOT have `overflow-hidden` or
  sticky breaks), right-aligned numerics, keyboard-navigable rows, and one `Change {range}`
  column replacing the three fixed ones. The `insightBadges` map hardcoded to three car ids is
  gone; "Trending" is now the top three movers in the current view.
- **Compare** (`CompareTray.tsx`): select up to 4 rows → a fixed tray → a dialog with all series
  rebased to percent change on a shared axis. Rebasing is mandatory here; a $185k E-Type and a
  $19.8k Spider are not comparable in dollars.
- **Scrub-to-read** on CarDetail and Garage: the header rewrites to the hovered month.
  **`src/lib/chartHover.ts` exists because Recharts 3 reports `activeTooltipIndex` as a *string*
  (`TooltipIndex = string | null`), where v2 gave a number.** A `typeof x === "number"` guard
  compiles, type-checks, and silently swallows every hover — this cost a debugging round.
- **Colour rule violations cleaned up.** The "remove the orange" pass had missed the charts:
  `hsl(38, 92%, 50%)` (the old amber) was still live in `Garage.tsx` and `BrandPage.tsx`, both of
  which also used green and red for *series identity* — a red line meaning "the Honda" on one
  screen and "a loss" on the next. New `src/lib/seriesPalette.ts` carries identity in luminance
  and dash pattern. Also fixed: green/amber status dots in `EndingSoonPanel`, green on a volume
  stat in `MarketSnapshot`, green "Bullish" sentiment on `CarDetail`, and the remaining
  `#1A1A1E`/`#0C0C0E`/`hsl(240, 5%, 47%)` literals. `ChartTooltip.tsx` replaces four copies.
- **`generatePriceHistory` now damps its noise to zero at the end.** It forced the last value to
  `endPrice` over a random walk, which left a visible cliff; summed across three garage cars the
  portfolio line appeared to fall off the chart. `generateStoryHistory` phase 4 damped likewise.
- Garage's stacked three-area chart is one portfolio line; its car cards lost the 160px empty
  photo placeholder in favour of a value sparkline and a paid/unrealised breakdown. BrandPage
  gained a `$`/`%` scale toggle — in dollars a $118k 911 and a $39k 944 can't be read together.
- Verified: `tsc` clean, lint clean on every touched file (remaining errors are all pre-existing
  `src/components/ui/*` shadcn debt), both builds, 4/4 Playwright, 1/1 vitest, plus a scripted
  interaction pass covering range propagation, reload persistence, star→rail, filters, the
  compare dialog, and scrub on both charts.
- **Merged to `main` (fast-forward, `8383e8b`) and pushed.** This is the first time the landing
  site reached `main`. Production deployed and verified live at borsa-auto.vercel.app.
- **`taxonomy/model-tree-and-marque-seeds` (`dd3ed2c`, ltree model taxonomy) is still unmerged**
  and is *not* an ancestor of this branch. It branched from `294535e`; merging it later will
  need a real merge, not a fast-forward.
- **The landing site is still not deployed.** It needs a second Vercel project on the same repo
  (build `npm run build:landing`, output `dist-landing`, plus `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY`) — a dashboard task, since the Vercel MCP can only create
  non-git-connected snapshot deployments. Without those env vars the waitlist form does not
  break the page; `joinWaitlist` returns a friendly error instead.

## 2026-08-04 — Dashboard UI pass: range bars, comparable trend charts, serif

Braeden called the 48x28px sparklines pointless. He was right, and investigating turned up two
real defects behind the cosmetic complaint.

- **`Sparkline.tsx` had two genuine bugs**, both fixed:
  1. **No shared y-domain.** Recharts auto-fits each chart to its own range, so in the screener's
     TREND *column* — whose entire purpose is comparing rows — a 1% mover and a 40% mover drew
     the identical full-height swoop. `ScreenerTable` now computes one `trendDomain` across all
     cars from percent-change-normalised series and passes it to every row. Verified by measuring
     rendered path heights: they now vary (15/8/11/5/10/4 px) instead of all filling the cell.
  2. **Duplicate SVG gradient ids.** Every instance used `spark-up`/`spark-down`, so a page had
     ~19 elements sharing 2 ids. Now `useId()` per instance — verified 19 ids, 19 unique.
  - Colours were also still hardcoded to the pre-monotone amber-era hues; they now inherit from
    the tokens via `currentColor` on the wrapper.
- **New `RangeBar.tsx`** replaces the sparkline on Market Movers cards: where the current price
  sits in its 52-week low/high. Bounds are derived from `priceHistory` at render time — no new
  data needed. `priceHistory` is 60 monthly points and its last element equals `avgPrice`, so the
  last 12 is a true 52-week window.
- **A trap worth not re-stepping in:** because `generateStoryHistory` walks monotonically to
  `endPrice` (= `avgPrice`), every series ends on its own 12-month extreme, so every range bar
  pins to an edge. I tried adding an overshoot to the generator to make it look better and
  **reverted it** — `change3mo/6mo/1yr` are hardcoded per car rather than derived from the
  history, so the overshoot made the range bar contradict the badge beside it (a card reading
  "+8.1%" with the marker near its 12-month *low*). There is a comment in `mockData.ts` saying
  so. The real fix is to derive those change fields from `priceHistory`; until then the pinning
  is truthful and the bar labels it "AT HIGH" / "AT LOW", which is a real signal rather than a
  rendering glitch.
- Market Indexes cards: sparkline promoted to a full-width 44px band at the card bottom (legible
  at last), summaries un-`line-clamp`ed, `flex-1` keeps the charts aligned across the row.
- **Serif carried into the app.** `.font-display` and the Instrument Serif `@import` moved from
  `landing.css` into `src/index.css` so app and site share one definition — `landing.css` now
  only imports JetBrains Mono. Applied to the TopNav wordmark and the page `<h1>`s in
  LiveAuctions / CarDetail / Garage / BrandPage. `font-semibold` was removed everywhere the
  serif is applied: Instrument Serif ships one weight and would synthesise a fake bold.
- Left alone: the `Gauge` icon beside the app wordmark (the landing wordmark's dot was removed,
  but the app's icon doubles as the home-link target). Worth a decision at some point.
- `public/product-preview.png` regenerated to match.

## 2026-08-04 — App goes monotone too; editorial serif; hero product screenshot

Braeden picked an RM Sotheby's-style editorial direction and a hero built around a tilted
screenshot of the real app, then asked for the orange and emoji to come out of the dashboard —
so this pass changes the **app**, not just the marketing site.

- **`--amber` is gone, app-wide.** Renamed to `--highlight` (`0 0% 82%`, a light neutral) and
  every hue zeroed in `src/index.css`; the old scheme had a 240 blue tint. 51 call sites across
  11 app files were renamed mechanically (`text-amber` → `text-highlight` etc.). Tailwind key
  renamed to match. The rename was deliberate: a token literally named `amber` rendering grey
  would mislead the next session. CLAUDE.md's token list is updated.
- The landing's palette override block in `landing.css` was **deleted** — app and site now share
  one palette from `src/index.css`. Don't reintroduce a second source of truth.
- **Emoji removed from the app** (🔥 in `ScreenerTable.tsx` and `BrandPage.tsx`, ★ in
  `Garage.tsx`, reworded to "star a car to add"). CLAUDE.md now says no emoji in the UI.
- **Type system is three roles, and the contrast between them is the brand:** Instrument Serif
  (display headlines, editorial voice), Inter (UI/body), JetBrains Mono (figures). `.display-xl`
  / `.display-lg` carry the serif via a new `.font-display` utility. Instrument Serif ships one
  weight — that's correct, size carries the emphasis, don't add `font-semibold` (it would
  synthesise a fake bold).
- **Hero is now a real screenshot of the dashboard**, `public/product-preview.png` (1440x900
  @1.5x, ~294 kB), treated as a *glimpse*, not a product shot: `rotateX(20deg)` under a
  `perspective: 1200px` wrapper, `skew-x-[.36rad]` so the left edge runs on a diagonal, bled off
  the right (`-mr-24 lg:-mr-56`), faded on two axes, and pushed back with `blur-[3px]
  opacity-[0.62]`. Both `maskImage` and `WebkitMaskImage` are set inline because Tailwind won't
  prefix `[mask-image:…]`. The parent section's `overflow-hidden` contains the bleed — verified
  zero horizontal overflow at 1440 and 390 wide. **Regenerate this image whenever the app's look
  changes**; a stale one is immediately obvious.
  `HeroBackdrop.tsx` was reduced to grid + bloom — it used to draw its own price chart, which
  competed with the real chart in the screenshot.
- **Pre-existing lint debt got dragged in** by the rename: the Stop hook lints files edited that
  turn, so touching 11 app files exposed 9 old errors. Fixed rather than worked around — added
  `src/lib/chartTooltip.ts` (`ChartTooltipProps`) to replace `any` on the three Recharts custom
  tooltips, typed the chart-data accumulators as `Record<string, string | number>`, and turned
  two ternary-as-statement expressions into `if`/`else`. Expect the same friction on any future
  broad rename touching `src/pages/*`.
- The wordmark is text only now — the small pulsing dot beside it was removed.

### Third-party names purged from the app (the licensing problem, now resolved)

The dashboard was displaying **Hagerty's published indexes with invented values**. Worth being
precise about what it was, because the same trap is easy to re-enter: none of it was ever wired
to anything. `HagertyIndexes.tsx` didn't even import `mockData.ts` — the index names, the 58.28
rating, and the sparkline arrays were hardcoded inline constants, and the cards linked out to
hagerty.com. There is no Hagerty API, feed, or licence.

- `HagertyIndexes.tsx` → **`MarketIndexes.tsx`** (file and component renamed; `Dashboard.tsx`
  import updated). Section label `HAGERTY INDEXES` → `MARKET INDEXES`. Index names are Borsa's
  own now: Hagerty Market Index → Borsa Market Index, RADindex → Modern Classics Index, Hagerty
  Hundred → Borsa 100. All hagerty.com links removed (the cards are plain `div`s, not `<a>`s),
  and the "Index data via Hagerty Price Guide" attribution is replaced.
- `MarketSnapshot.tsx`: "Hagerty Market Rating" → "Borsa Market Rating".
- `EndingSoonPanel.tsx`: the market-news list was invented headlines bylined to **real
  publications** (Hagerty, Road & Track, Autoblog, Bring a Trailer) — made-up copy attributed to
  outlets that never wrote it. All bylines are now "Borsa Auto". One headline that asserted a
  specific figure about a real event ("Mecum Kissimmee 2025 sets record with $183M") was
  rewritten generically.
- `mockData.ts`: the "Hagerty Valuations" paid add-on → "Valuation Reports"; three prose
  `insight` strings referencing Hagerty indexes rewritten.
- **Rule going forward:** do not put a third party's index name, rating, byline, or logo in the
  UI without an actual agreement behind it. The components carry comments saying so.
- **Deliberately kept:** auction-house names (Bonhams, Mecum, RM Sotheby's, Gooding) in the
  Upcoming Auctions panel. Listing public auction events is what an aggregator legitimately
  does. The *dates* are placeholder, though — replace them with real ones before launch.
- Flat sparklines fixed at the same time: the German Cars Index line was hardcoded
  `[60, 61, 60, 61, …]` and read as a broken chart rather than a flat market. All four featured
  index sparklines now carry visible volatility.
- `tests/smoke.spec.ts` needed a fix as a consequence: "Borsa Auto" now appears six times on the
  dashboard (wordmark + five news bylines), so the bare `getByText("Borsa Auto")` hit a strict
  mode violation. Scoped to `getByRole("link", { name: "Borsa Auto", exact: true })`.
- The hero preview asset was regenerated after all of this — `public/product-preview.png` is
  clean now.

## 2026-08-04 — Landing site: monotone palette, cut Problem section, scroll reveals

Design pass on `landing/waitlist-page` after Braeden reviewed the first version. His notes: it
read as AI-generated, the amber had to go, and there was content on the page that isn't earned
yet. Hero content is still not settled — don't treat it as final.

- **Monotone palette, landing only.** `src/landing/landing.css` now overrides the design tokens
  in a `@layer base :root` block *after* the `../index.css` import, so it wins on the landing
  site and changes nothing in the app. All hues are zeroed (`0 0% x`) — the app's `240` blue
  tint is gone. `--primary` is near-white, so CTAs are white-on-black.
- **Green and red are the only colour on the site and mean exactly one thing:** appreciation and
  depreciation. Do not reuse them for status, success, or emphasis. The waitlist success tick is
  deliberately white for this reason, and the hero trace is grey rather than green.
- **Removed as AI tells:** every `.eyebrow` label (the small uppercase letterspaced section
  kickers) and the zero-padded `01 / 02 / 03` numbering. The `.eyebrow` utility is deleted, not
  just unused. Thesis points now use plain unpadded numbers; product cards have no label at all.
- **Deleted `Problem.tsx`** and its entry in `pages/Landing.tsx`. Page order is now Hero →
  MarqueTicker → Product → Thesis → Access → Footer.
- **Hero was trimmed** to headline + subhead + two CTAs. The "Coverage / Depth / Output" pillar
  strip was filler and is gone.
- **Scroll reveals** via `src/landing/lib/useReveal.ts` — IntersectionObserver, fires once then
  disconnects, returns `{ref, visible}` to pair with `revealClass(visible)`. It is a hook rather
  than a wrapper component on purpose: several call sites are grid/flex children where an extra
  wrapping `<div>` breaks the layout. Under `prefers-reduced-motion` it sets visible immediately
  — verified with Playwright that reduced motion yields opacity 1, not permanently hidden text.
  The Product feature grid reveals **as one unit**, not card by card: the cards sit in a
  `gap-px bg-border` grid and translating them individually opens the hairline seams mid-animation.
- Dropped the sticky left column in `Thesis.tsx` — with only three short points the heading
  parked itself next to the founder quote and looked like a bug.
- Verified: reveal starts at opacity 0 and reaches 1 on scroll, form still submits and dedupes,
  `/dashboard` still resolves to the landing 404, no console errors, app smoke tests 4/4.

## 2026-08-04 — Public landing site (separate build) + waitlist table

Branch `landing/waitlist-page`, cut from `main`. Marketing site only — no app code touched
beyond three shared config files.

- **Separate Vite build, not a route.** `vite.config.landing.ts` sets `root: landing/` and
  outputs to `dist-landing/`. `landing/index.html` + `landing/entry.tsx` are the entry; all
  real source lives in `src/landing/`. Scripts: `npm run dev:landing` (port 8081),
  `npm run build:landing`. The landing bundle imports **zero** app pages — the dashboard is
  absent from it, not merely hidden, so there is no guessable URL into the app. Verified by
  grepping the built JS and by hitting `/dashboard`, `/auctions`, `/garage` (all render the
  landing 404).
- **Two gotchas that will bite if this config is edited:**
  1. `envDir: __dirname` is required. Vite defaults `envDir` to `root`, so without it the
     repo-root `.env` is never read and `VITE_SUPABASE_*` come back undefined.
  2. The entry file must live *inside* `landing/`. A `<script src="../src/...">` escaping the
     root builds fine but 404s in dev — Vite doesn't rewrite it to `/@fs`. Hence the thin
     `landing/entry.tsx` that re-exports from `src/landing/`.
- **`public.waitlist` table** (migration `create_waitlist_table`): id, email, name, comments,
  created_at, with format/length CHECKs and a case-insensitive unique index on email. RLS on,
  **one INSERT policy for anon+authenticated and no SELECT/UPDATE/DELETE policy**. Verified
  with the anon key: SELECT returns `[]`, DELETE returns 204 but removes nothing. Read
  signups from the Supabase dashboard or with a service-role key.
- **Waitlist submission deliberately does not use `@supabase/supabase-js`**
  (`src/landing/lib/waitlist.ts`). One unauthenticated INSERT doesn't need the auth/realtime/
  storage machinery — it cost ~90 kB gzipped. A plain `fetch` POST to PostgREST halved the
  bundle (409 kB → 197 kB raw, 63 kB gzipped). Duplicate email = HTTP 409 with body
  `code: "23505"` → "You're already on the list." The app still uses the shared client; this
  is the one intentional divergence from the CLAUDE.md rule.
- **Hero animation is a designated slot.** `src/landing/components/HeroBackdrop.tsx` takes no
  props, is imported only by `Hero.tsx`, and is meant to be replaced wholesale (Braeden is
  sourcing an animation from a tool like 21st.dev). Keyframes it uses live at the bottom of
  `src/landing/landing.css`. Current placeholder: drifting grid + self-drawing price trace,
  pure SVG/CSS, no new deps, honours `prefers-reduced-motion`.
- **Deliberately no fabricated numbers anywhere on the page.** The hero stat strip and the
  marque ticker carry labels and model names only — no invented prices, volumes, or user
  counts. Keep it that way; if the ticker should show real sales, read them from Supabase.
- **Placeholders that must be replaced before the link is shared:** the founder quote in
  `Thesis.tsx` (bracketed `[REPLACE ME]`, conspicuous on purpose) and `CONTACT_EMAIL` in
  `src/landing/config.ts` (`hello@borsaauto.com`, domain not yet owned).
- Privacy/Terms drafts in `src/landing/pages/` are accurate for the site as built but have had
  no legal review — needed before taking money or opening logins.
- Shared files touched: `package.json` (2 scripts), `tailwind.config.ts` (+`./landing/**/*.html`
  glob, and `require("tailwindcss-animate")` → ESM import to clear a pre-existing
  `no-require-imports` error the verify hook surfaced once the file was edited — CSS output is
  byte-identical, same content hash), `tsconfig.app.json` (+`landing` in include),
  `.gitignore` (+`dist-landing`),
  `.claude/launch.json` (+landing server). No app source changed; `npx playwright test` still
  green (4/4).
- **Vercel is not wired up yet.** Plan is a second Vercel project on the same repo with build
  command `npm run build:landing`, output `dist-landing`, and `VITE_SUPABASE_URL` +
  `VITE_SUPABASE_ANON_KEY` set on that project. The root `vercel.json` SPA rewrite works for
  both because the landing build emits `index.html`.

## 2026-07-19 — Local .env, launch config, first commit of tooling to main

- Created `.env` (gitignored) with `VITE_SUPABASE_URL` + anon key, fetched via the Supabase
  connector — the anon key is publishable-by-design. `npm run dev` now shows live data
  locally; verified visually (RESULTS tab renders real rows). Recreate `.env` from
  `docs/PROJECT.md` if lost.
- Added `.claude/launch.json` (dev server on port 8080) for browser preview.
- Committed and pushed to `main`: docs restructure, changelog, hooks, smoke tests,
  playwright config. Push auto-deploys to Vercel; `npm run build` verified green first.
- Deleted `CLAUDE.md.local-backup` (fully superseded by the merged CLAUDE.md).

## 2026-07-19 — Documented pipeline failure modes in docs/PROJECT.md

- No code changed. Expanded the Data pipeline section with the July 13–19 incident learnings
  (fixed in a separate Claude session): Make's "Upsert" module is a plain INSERT (Ignore error
  handler now skips duplicate URLs), `maxErrors: 3` auto-deactivates the scenario, the DB
  trigger derives year/make/model from URL slugs because the Apify actor degraded, non-vehicle
  rows are tagged `bringatrailer-non-vehicle`, and Supabase free tier auto-pauses after ~7 idle
  days. Weekly health check: scheduled task `borsa-auto-data-pipeline-review` (Wed 9:07am).
- Verified live via connectors: scenario active on 15-min schedule with Ignore handler in
  blueprint; 58 rows, 0 vehicle rows missing fields, 0 duplicate URLs, latest insert 23:20 UTC.

## 2026-07-19 — Verification hooks + Playwright smoke tests

- Added Claude Code Stop hook (`.claude/settings.json`, scripts in `.claude/hooks/`): after any
  turn where Claude edited `.ts`/`.tsx` files, runs `npx tsc --noEmit` (whole repo) and eslint
  on the edited files only; failures block the stop and feed errors back to Claude.
  Lint is per-file because the repo has ~26 pre-existing eslint errors (cleanup task pending).
- Added `tests/smoke.spec.ts` (4 tests: dashboard redirect+render, brand page, garage, auctions
  RESULTS tab showing Supabase-backed rows). Tests are hermetic: `playwright.config.ts` now has
  a `webServer` block that boots vite with dummy `VITE_SUPABASE_*` env vars, and tests stub
  `**/rest/v1/auctions**` via `page.route` — no `.env` or real database needed. Run with
  `npx playwright test`. Gotchas: the Supabase results table is on the RESULTS tab (default tab
  is LIVE); the results query filters `sold_date` to the last 90 days, so stub rows need recent
  dates; "$85,000" appears in both stats and table (use `getByRole("cell", ...)`).
- Ran `npm install` — node_modules was stale after pulling `8622a04` (missing
  `@supabase/supabase-js`); installed Playwright Chromium.
- `.gitignore`: added `.claude/settings.local.json`, `.claude/.pending-check`, `test-results/`,
  `playwright-report/`.

## 2026-07-19 — Docs restructure: lean CLAUDE.md + docs/PROJECT.md

- Rewrote `CLAUDE.md` per Anthropic best practices (short, rules-only, always-loaded).
- Moved deep reference content (DB schema, Apify/Make pipeline, service IDs, key decisions)
  from the old long CLAUDE.md into `docs/PROJECT.md` — linked, not `@`-imported, so it doesn't
  load every session.
- Converted this file from mixed notes into a newest-first change log; change-log rule in
  CLAUDE.md updated to match.
- `CLAUDE.md.local-backup` (pre-merge local rules doc) is now fully superseded — safe to delete.

## 2026-07-19 — Synced with GitHub; merged CLAUDE.md versions

- Fast-forwarded `main` to `8622a04` after removing a stale `.git/index.lock`.
- Remote commit shipped its own CLAUDE.md (project/infra doc) which conflicted with the local
  untracked rules-focused CLAUDE.md; the two were merged (then restructured, see entry above).

## 2026-06-26 — Live Supabase data on auctions list (`8622a04`)

- `src/pages/LiveAuctions.tsx`: auction *results* section now fetches from the Supabase
  `auctions` table via TanStack React Query; live/upcoming section still uses mock data.
- Added `src/integrations/supabase/client.ts` (reads `VITE_SUPABASE_URL` /
  `VITE_SUPABASE_ANON_KEY`). **No `.env` is checked in** — live data works on Vercel but a local
  `.env` must be created by hand for `npm run dev` to show real data.
- Added `vercel.json`; Playwright config/fixture updates; `package.json` dependency bump.
- This commit also added the long project-context CLAUDE.md (content since moved to
  `docs/PROJECT.md`).

## 2026-04-13 — Brand pages (`9da9439` and predecessors)

- Added `/brand/:make` route (`src/pages/BrandPage.tsx`): header, dynamic stats, multi-line
  price-history chart, per-model grid.
- Added `BrandMeta` / `brandMeta` to `src/data/mockData.ts` (country, founded, segment,
  insight, notable sales).
- Heat-map tiles, dashboard search results, and CarDetail breadcrumbs link to brand pages.

## 2026-04-13 — Functional dashboard search (`c0353b1` and predecessors)

- Dashboard search wired up against mock data (several iterative commits).

## 2026-04-13 — Initial scaffold

- Project scaffolded with Lovable.dev (React 18 + Vite + Tailwind + shadcn/ui), then
  transitioned to Claude Code for development. `bun.lock*` files are stale Lovable leftovers —
  the project uses npm.

<!-- New entries go directly below the --- divider above (newest first). -->
