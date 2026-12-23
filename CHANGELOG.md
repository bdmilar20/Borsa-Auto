# Changelog

Notable changes to Borsa Auto, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The app deploys continuously from
`main`, so entries are grouped by date rather than version. Decisions behind the larger
changes are recorded in [`docs/adr/`](docs/adr/README.md).

## 2026-12-22

### Fixed

- Signing out waits up to five seconds for settings, garage and watchlist changes to save and
  asks before discarding changes if a save fails or takes longer. Discarded changes stay
  discarded after reconnecting. A failed sign-out leaves you signed in and shows the error.
- Changing accounts while a save is under way no longer writes that save, or its late reply, to the
  other account. Pages start afresh for the new account.
- A garage, settings, watchlists or stars kept only in the browser now belong to the account that made
  them. Older browser data that does not say whose it is stays stored, but is no longer shown or
  added to an account. When a car or list on the device conflicts with the account copy,
  the account copy is shown and the device copy is set aside on the device, never uploaded again.
- Settings, garage and watchlist changes made in quick succession are saved in order. When one fails,
  only that change is undone, and it is not sent again with the next one.
- Stars added in two tabs or on two devices are all kept, and two default watchlists become one.
- Settings save only the answers you change and show the save status when reopened.
  Watchlists, including starred models, also report failed saves on a full device.
- Auctions, the screener, market snapshot, garage, watchlists, onboarding, research and car photos no
  longer show zeros, empty lists or endless loading when their data is loading or failed to load.
- Garage cost basis includes all recorded purchases. Market value and gain show how many
  cars they cover. Gain compares only cars with both a purchase price and market data.
- Models with no known years no longer show year 0.
- The data quality page says so when its report, alerts or stage times are empty or incomplete, instead
  of reporting zeros, no alerts or every stage on time.
- Bring a Trailer lookups reject empty, cut-short, maintenance and other non-listing pages. The daily run
  still tolerates occasional listing lookup failures.
- A watchlist shows no count while it loads.

## 2026-12-21

### Fixed

- Signed-in watchlist changes keep syncing when one view closes and another stays open.
- Changing a setting after saved preferences failed to load no longer replaces them with the
  defaults: nothing is saved, the preferences load again, and the page says they are unavailable.
- A read that fails in the garage, auction results, watchlist panel, search, brand top sales or a
  research brief now says so instead of looking empty or missing.
- Data already on screen in the app, including every dashboard panel, stays there when a later
  refresh fails.
- One account's stars no longer show in or upload to another account on the same browser, even
  when browser storage is full or a watchlist fails to load. Each account's stars are kept.
- "Skip for now" no longer overwrites saved answers after a failed refresh, and finishing
  onboarding no longer adds a car twice when the garage failed to load.
- Stars keep syncing after a failed refresh, and a watchlist that fails to load now says so.
- The data quality page no longer says no job is overdue when the alerts could not be read.
  Research indexes, sign-in methods and two-factor also say when they are loading or unavailable.
- Models with more than 1,000 sales no longer risk skipped or repeated sales in their history.
- The value range on a car page no longer starts from the 50 newest sales, some of them replicas or
  projects, before the full history loads.
- Resizing a dashboard panel no longer scrolls the page before the pointer moves.
- Live auctions from makes with an accented name, such as Citroën, are matched to their make.

## 2026-12-12

### Fixed

- Live auctions and daily results now load on schedule. pg_cron runs both ingest jobs through
  a Supabase Edge Function instead of GitHub Actions, whose scheduler skipped most runs (10
  of 120 hourly live syncs in five days). The watchdog now restarts a late job itself, so it
  no longer needs a GitHub token ([ADR 0015](docs/adr/0015-schedule-ingest-in-pg-cron.md)).

## 2026-12-11

### Added

- A daily data-contract check of the published index, segment, model-price and freshness
  data, read with the public key: not-null, uniqueness, accepted ranges, index base month
  and gaps, and freshness (newest sale under 48 h). It fails the scheduled run with a job
  summary when a contract breaks; `npm run check:data` runs it locally
  ([ADR 0014](docs/adr/0014-data-contracts-on-the-public-api.md)).
- The data contracts also check the `auctions` table through its daily stage counts: every
  stage known, the priced flag and exclusion reason agreeing with the classifier, and
  sell-through between 60% and 90% (78.6% today). A measured profile of the table
  (duplicates, null rates, price and year bounds, thin models) is in
  [PROJECT.md](docs/PROJECT.md#source-profile-auctions-measured-2026-12-11).
- CI fails when a definition kept in both SQL and TypeScript drifts: the index parameters,
  the collector-car and comparable-sale rules and the `/data` stages are read from the
  newest migration and compared with the app (`src/lib/sqlParity.test.ts`).
- Unit tests for the Supabase reads behind prices, the index, research briefs, /data and
  user data (auctions, sales, research and data-quality queries; preferences, watchlists
  and garage hooks): paging, empty and null rows, errors, local fallback. These files go
  from 0-31% to 69-98% line coverage.
- Running the app locally without Supabase credentials shows a setup page naming the missing
  variables instead of a blank screen, and the README's quickstart lists what works on a
  fresh clone (tests, browser tests, builds) and the one-time Playwright browser install.

### Changed

- Search downloads the model list (~360 KB) when you hover, focus or open it, rather than
  on every page load; pages that show no model data no longer fetch it.

### Fixed

- The market screener and the dashboard watchlist show a dash instead of a change when
  either end of the window rests on fewer than 5 sales, the rule the movers list and
  variant table already used. Thin models quoted moves like "+836%" from a handful of
  cars, and models with no recent sales read "+0.0%".
- The screener's default Relevance order no longer opens with motorcycles and trailers:
  models the ranking leaves out tied with the top model and sorted to the front.
- The app footer no longer says results refresh hourly: it reads "loaded daily; prices and
  indexes recalculated hourly" and shows the newest sale date and an as-of time in UTC.
- The market snapshot's top sale leads with the car and its sale date; a milestone title
  such as "Lot #250,000" no longer reads like a price when cut short.
- On /research the index column says it is loading until the indexes arrive, instead of
  briefly telling screen readers every basket is too thin to quote.
- The compare tray, brand pages, similar cars and the one-year figure on car pages, the
  garage watchlists and the onboarding picks apply the same 5-sale rule: a change from too
  few sales shows a dash. The screener and compare tray label the rolling median "Median"
  rather than "Avg Price".
- Model charts' screen-reader summaries (brand, car and compare charts) follow the same
  rule: a series whose window rests on fewer than 5 sales at either end reads "not enough
  sales to quote" instead of a change.
- On a tablet (768-1023px) the header's account button sat off screen; the search field
  now widens from 1024px. Research's earlier-month links are 24px tap targets on a phone.
- A model priced only through its variants (the Mercedes-Benz 300SL, as Gullwing and Roadster;
  Volkswagen's military vehicles) no longer reads "Model not found": its page lists the
  variants with their own medians, and each variant links back to it and to its siblings. A
  model with no sale in five years (the Schwimmwagen) says when it last sold instead.
- The dashboard's "top sale, last 12 months" and brand-page top sales took 4-11 s and
  sometimes timed out; two partial indexes on sold prices bring the query to a few
  milliseconds.
- The price model and research briefs refreshed before the daily ingest and so trailed the
  newest results by a day; they now run at 07:10 and 07:25 UTC, after it.
- The daily results ingest no longer fails outright when one listing page BaT has since
  deleted returns 404, so new results keep arriving. Ingest requests also time out and
  retry with jittered backoff, and a malformed BaT item is dropped instead of stopping the
  run ([ADR 0013](docs/adr/0013-validate-and-retry-ingest-without-dependencies.md)).
- Sorting the market screener from the keyboard keeps focus on the column header instead
  of dropping it to the top of the page.
- A request for a build file that no longer exists (a tab left open across a deploy) now
  gets a 404 instead of the app's HTML, so it fails as a missing file rather than a
  MIME-type error.
- Brand pages no longer scroll sideways on phones: the model table scrolls inside its own
  box, and thumbnails are smaller below 640px.
- Brand page tabs name the make as the data spells it ("Mercedes-Benz", not
  "mercedes-benz"), and an unknown make reads "Brand not found".
- Every app page was unresponsive for several seconds on phones while search loaded its
  model list: month labels and car classification were recomputed per point. Lighthouse
  blocking time on /methodology and /data fell from ~10 s to under 0.1 s in a throttled
  local build.
- Fonts start loading with the page instead of after the stylesheet, on the app and the
  landing page.
- Research pages no longer jump while they load: the brief list, summary, chart, top sales,
  price distribution and movers hold their loaded height (layout shift on /research 0.26 to
  0.00, on a brief 0.12–0.26 to 0.05 or less).
- A brief's Biggest moves panel loads faster on a first visit: it fetches only the models
  that sell 24 or more a year, in one request (12 KB for Porsche and 86 KB for the market,
  against 357 KB in three before).

## 2026-12-10

### Added

- Public [Data quality](https://borsa-auto.vercel.app/data) page: every BaT result counted
  from ingest to index with the reason each exclusion applies, coverage by year and make,
  model-mapping and outlier counts, self-checks, and live pipeline freshness.
- Research briefs at `/research`: one per make with 100+ sales a year, one per index
  segment, and a monthly State of the market brief. Each gives volume, sell-through,
  median price, top sales, the price distribution, the biggest movers and a short
  narrative written from those figures; the index is quoted only where enough models
  trade each month. Briefs are public, printable and have their own URLs
  ([ADR 0011](docs/adr/0011-research-briefs.md)).
- Ingest watchdog: a database job checks every 30 minutes for a missed results ingest or
  live sync, which GitHub's scheduler can skip, and lists overdue jobs on `/data`. With a
  GitHub token in Vault it also restarts them
  ([ADR 0012](docs/adr/0012-ingest-watchdog-in-pg-cron.md)).
- Car page depth: a sortable comparable-sales table (date, year, mileage, result, price,
  link to the listing) covering five years of priced results; a Price drivers tab with
  price against mileage on a log scale and a model-year breakdown; and a model-family
  table comparing each variant's median, change and sales, with changes quoted only where
  both ends of the window rest on enough sales.
- A licensed Wikimedia Commons photo on the car page for 184 models, credited to its
  author and licence ([ADR 0010](docs/adr/0010-licensed-model-photos.md)).
- Ingest run health: each scheduled ingest writes a job summary and an `ingest_runs` row,
  and fails (emailing the owner) when the data is stale. The app footer shows
  "Data as of" the newest sale, linked to the freshness table on `/data`.
- Model photos for 107 more models (291 in all), each checked against the model's
  generation. The brand page model list, search results and similar-model cards now show
  the photo as a thumbnail, or the make's monogram where there is none.

### Security

- Database grants cut back to what the app uses (market data read-only, user tables own
  rows only, views run as the caller), a Content Security Policy and security headers on
  both sites, and workflows pinned to commit SHAs with read-only tokens. Reporting policy in
  [`SECURITY.md`](SECURITY.md).

### Removed

- Mock data from the app. Plans and upgrade prompts, notifications, price alerts and the
  car page's illustrative cost-of-ownership card had no data behind them and are gone;
  garage and watchlists use only the user's own rows.

### Changed

- Ariel, American Bantam and Airstream now count toward their country indexes (British,
  American), matching the country their car pages already showed. Ariel adds 121 sales
  to the British index base; American Bantam 5; Airstream none yet.
- Landing page brought up to date with the app: the hero shows the real "sales through"
  date and daily cadence instead of "live", five product panels cropped from real captures
  (index, movers, car page, research brief, data quality), coverage counts from the data
  quality views, links to the public research briefs and data quality report, and a share
  image for link previews.
- Landing page and README screenshots recaptured from the current app (tiling dashboard,
  research briefs, data quality, car photos).
- Repository cleanup: removed vendored agent skills, scaffold leftovers, 33 unused UI
  components and 30 unused dependencies. `npm run lint` now covers the whole repo and runs
  in CI, which also builds the landing site. Added a license, Dependabot, ADRs and this
  changelog, which replaces the agent work log.
- Faster first load. Each page now loads its own code, with a placeholder in the page's
  shape while it arrives, and charts download only on pages that draw one. The app's
  first download is about half what it was (one 1.2 MB script before). The search palette
  loads when first opened, and market data no longer refetches each time the tab regains
  focus.

### Fixed

- The landing page's Coverage section never appeared: its reveal animation started
  watching before the figures loaded, so the section stayed transparent.
- Content no longer jumps while the dashboard's index chart and the methodology page's
  chart load: both hold the space the loaded chart takes.
- Screen readers now hear the screener as a table: each row keeps its cells and the model
  name is a real link, instead of the whole row being one link with buttons inside it.
  Range chips, heat-map tiles and the search button are named by the text they show, and
  the heat map's small sales line is readable (4.5:1).
- Research briefs no longer repeat the make in top sales ("2006 Ford GT", not "Ford Ford
  GT"), label the listing link "On BaT", and give /research and each brief its own tab title.
- On phones, the car page's tabs scroll in their own row instead of widening the page
  and pushing Sign in off screen, and chart month labels no longer print over each other.
- A page that fails to load (say, a tab left open across a deploy) shows a Reload button
  instead of a blank screen.
- The Data quality page no longer scrolls sideways on phones; every page now names its tab;
  live auction cards drop the empty band above the title; the research brief chart no longer
  stretches the index across 0 to 200; International Harvester models get a country; low-
  contrast text on the car page's price model and year breakdown is now readable.

## 2026-12-09

### Added

- **Live auctions.** The Live and Ending Soon tabs show BaT's running auctions, synced
  hourly ([ADR 0009](docs/adr/0009-hourly-live-auction-sync.md)).
- **Index family.** Eight segment indexes (German, Italian, British, Japanese, American;
  Blue Chip, Core, Attainable) computed by the headline index's method
  ([ADR 0003](docs/adr/0003-chained-index-in-postgres.md)).
- **Price model** on the car page: what manual, mileage, ownership, reserve and market spec
  are associated with for that model, replacing an illustrative card
  ([ADR 0006](docs/adr/0006-hedonic-price-model.md)).
- **Variant pages.** BaT model pages are split into models and variants (Aventador SVJ,
  Countach LPI 800-4) with a family view and three-level breadcrumb
  ([ADR 0005](docs/adr/0005-split-bat-model-pages-into-variants.md)).
- Accounts: Google, GitHub and email-code sign-in, optional TOTP, a settings page with
  linked sign-in methods and account deletion. App routes require sign-in; the landing
  site shows the live index and links to it.
- Onboarding, saved preferences, watchlists and a garage of owned cars, stored per user in
  Supabase under row-level security.
- Terminal-style dashboard: one range selector, screener with filters and sort, treemap
  heat map, market snapshot, Cmd+K command palette, customizable and reorderable panels.
- One stock-style chart everywhere: real time axis, crosshair readout, range buttons, and
  drag to measure the change between two months.
- Car page stat strip, individual sales as dots and monthly volume bars.
- Cars & Bids importer for an authorized results export (`scripts/ingest/cars-and-bids.ts`).
- `/methodology` explains the index, data and price model.

### Changed

- Prices use stock vehicle lots only: parts, trailers, replicas, modified and race cars are
  excluded ([ADR 0004](docs/adr/0004-price-stock-vehicle-lots-only.md)). Index levels
  moved as a result; that was the correction.
- Brand identity: true-black ground, square corners, Geist and Geist Mono, a woven-grid
  mark drawn per optical size.
- Layout fills wide screens up to 2560px; panels stack cleanly on phones.
- Movers and default lists rank by dollar volume, need enough sales at both ends of the
  window, and leave out motorcycles, work trucks and umbrella model pages.

### Removed

- Drag-to-zoom on charts: dragging measures, range buttons set the window.
- The 1M range: every series is monthly, so it drew a single segment.
- The landing waitlist, replaced by sign-up.

### Fixed

- HTML entities in auction titles (`4&#215;4`) are decoded, in new and existing rows.

## 2026-12-08

### Added

- **Real data.** BaT ingest: a resumable backfill across ~2,350 model pages and a daily
  GitHub Action for new results ([ADR 0001](docs/adr/0001-ingest-bat-results-feed.md)).
- Dashboard, car and brand pages read live model prices from a materialized view
  refreshed hourly ([ADR 0002](docs/adr/0002-rolling-median-model-price.md)).
- **Borsa Collector Car Index**, 100 = January 2020, computed in Postgres.
- CI: typecheck, unit tests, lint, build and Playwright smoke tests on every PR.

### Removed

- The Apify → Make.com pipeline, which had stopped writing data.
- Fabricated content with no data behind it: chart annotations, sentiment, brand insight
  copy, placeholder index values and hardcoded snapshot stats.

## 2026-10-06

### Added

- Waitlist responses delivered by email through a signed Supabase → Vercel function
  (retired on 2026-12-09 with the waitlist).

## 2026-09-02

### Added

- Landing site live at www.borsaauto.com.

## 2026-08-15

### Changed

- Landing copy repositioned for both sides of the market: buyers and collectors, sellers
  and dealers.

## 2026-08-05

### Added

- One shared time range across the dashboard, persistent watchlist, screener filters,
  compare up to four models on a rebased axis, scrub-to-read on charts.

### Fixed

- Market movers took the first four rows instead of ranking by change.
- Screener trend sparklines each auto-scaled, so a 1% and a 40% move looked the same.

## 2026-08-04

### Added

- Public landing site, built separately from the app (`vite.config.landing.ts`).

### Changed

- Monotone palette across app and landing; green and red mean only up and down
  ([ADR 0008](docs/adr/0008-monotone-palette.md)).

### Removed

- Third-party index names, ratings and bylines that had no licence behind them.

## 2026-07-19

### Added

- Playwright smoke tests that stub Supabase, and agent verification hooks.

## 2026-06-26

### Added

- First live Supabase data, on the auction results list.

## 2026-04-13

### Added

- Initial app scaffolded with Lovable (React, Vite, Tailwind, shadcn/ui) on mock data:
  dashboard, search, car and brand pages.
