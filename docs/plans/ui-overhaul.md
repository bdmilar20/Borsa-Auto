# UI overhaul — spec and progress log

Spec, reference table and iteration log for the December 2026 UI overhaul (merged in PR #3).
The reference table is the living part: extend it when researching a UI change.

## Progress log (newest first — resume from here after any pause)

### Iteration 5 — 2026-12-09
- Merged D (12-col terminal dashboard, treemap heat map, ⌘K palette, Customize sheet, single
  range selector, AppFooter). Resolved a smoke-test conflict; fixed the onboarded-prefs init script
  (it reran on reload and wiped saved layout). 155 unit + 21 Playwright green.
- Review at 1920/2560/375: no narrow rail; heat map full-width (1920) / beside screener (2560);
  mobile single column. Design critique — top 10, dispatched as slice H unless noted:
  1. Snapshot "—" for seconds: `auctions` count queries hit the anon statement timeout (500) on
     cold load → derive sold count from model stats, skeletons, retry, unapplied index migration.
  2. Movers/suggestions still show motorcycles, umbrella slugs (Honda CR & CRF 1963–2026,
     Mercedes AMG 1984–2026), work trucks (F-Series), big symmetric falls → slice G (relevance).
  3. Watchlist names truncate at 375. 4. Screener's empty middle at 1920, wrapping headers.
  5. Dead space under watchlist/indexes at ≥1920. 6. Pinned indexes unused. 7. Personalisation
  from onboarding not visible. 8. Treemap over-saturated. 9. Clunky "window" sentence.
  10. Cmd+K (meta) not opening the palette.
- Running: G (relevance, car skeletons, Settings crash, 375 pass on other pages, landing reveal),
  H (dashboard critique fixes). Then: recapture `product-preview.png`, final PR update.

### Iteration 4 — 2026-12-09
- Merged F (chart polish, one chart everywhere, car page stat strip + sale dots + volume, brand
  page) and E (onboarding, Settings preferences, real Garage). 138 unit + 17 Playwright green.
  MEMORY.md entry written.
- Review at 1920: car page now reads like Classic.com + Robinhood (six tiles, dot cloud, volume
  bars) — good, but tiles/dots take ~8s to appear with no placeholder; brand page solid, one
  outlier spike dominates the % chart. Waiting on D (dashboard).
- Next (wave 3): skeletons for slow car-page data; exclude motorcycles/non-collector trucks from
  defaults (curated list; no vehicle-type field in data); Settings crash under dev bypass; 375
  pass across pages; recapture `product-preview.png` after D; self design-critique.

### Iteration 3 — 2026-12-09
- Merged wave 1: A charts (`StockChart`), B relevance/carContext/MakeMark/preferences + migration
  (not applied), C crisp logo, landing narrative, methodology page + `AppFooter`. Typecheck, 109
  unit tests, 12 Playwright tests green. Playwright now pins `VITE_DEV_AUTH_BYPASS=0`.
- Visual study done in the built-in browser (takeaways in "Visual study" below). TradingView,
  Mercury and Stripe direct visits needed a site approval nobody could give overnight; covered via
  image-search screenshots instead (TradingView, Mercury, Hebbia rows).
- Review of merged work at 1440 (ranked defects): (1) movers still led by a motorcycle ("Honda
  CR & CRF" +258%) — relevance helpers exist but aren't wired; (2) two range selectors on the
  dashboard; (3) y-axis ticks collapse to duplicates on small spans after zoom ("104, 104");
  first x label clipped; (4) methodology/landing use a second chart (`IndexChart`) with an
  inverted white active pill — violates Bloomberg's one-convention rule; (5) mock ending-soon and
  news still in the dashboard rail; (6) car page lacks a stat strip and individual sales.
- Landing reviewed at 1440: one coherent narrative, Linear-style footer with giant wordmark, data
  credit and disclaimer — good. Open items: product panels crop the stale `product-preview.png`
  (shows the old Ford GT outlier) → recapture after the dashboard lands; scroll reveals leave
  sections blank for ~1s on fast scroll → shorten/soften; hero chart is being swapped to StockChart (F).
- Wave 2 dispatched: D dashboard redesign, E onboarding + Settings prefs + real Garage,
  F chart polish/unification + car and brand pages.

### Iteration 2 — 2026-12-09 (after usage reset)
- Wave 1 agents hit the 5-hour limit mid-slice; resumed (work was uncommitted in their worktrees
  `agent-ad4bcc36…` charts, `agent-a3b7927c…` data, `agent-a1fc21e1…` brand).
- New requirement (loop doc updated): study 20–30+ fintech/AI-native sites and add a reference
  table; every major screen must trace to named references. Research agent running → notes
  `fintech-references.md` — folded into "References" below (29 sites, screen mapping).
- Decisions from references: car page plots individual hammer prices as dots under the median
  line (Classic.com); dashboard panels behave as widgets with saved layouts (Koyfin, Robinhood
  Legend, Sentry); ⌘K model search in the shell (Bloomberg command line); landing hero shows the
  live index, no stock art (Ramp, Stripe, Linear); footer carries data-source credit and a
  "not an appraisal" disclaimer (TradingView, Mercury); onboarding is goal-first, 4 questions,
  pre-builds the watchlist (Betterment, Appcues); Garage shows cost basis vs estimated value as a
  range (Carta, Hagerty).

### Iteration 1 — 2026-12-09
- Done: research digest (sources below), this spec, baseline screenshots at 1440.
- Dev-only auth bypass added for visual review: `VITE_DEV_AUTH_BYPASS=1` in the gitignored
  `.env.local` lets `RequireAuth` render app routes signed out. Guarded by `import.meta.env.DEV`,
  so it is compiled out of production builds. Launch config `dev-ui` (port 8095, auto-moves).
- Baseline defects seen (ranked): (1) movers/screener led by thin outliers — Ford GT +2898%,
  Yugo GV +3746% on 2 sales; (2) headline chart has two date labels total, no axis, no crosshair
  readout beyond the header; (3) dashboard is one long column with a 300px rail; heat map last;
  (4) Methodology is a top-nav tab; (5) mock news/ending-soon in the rail reads fake.
- Wave 1 dispatched (Sonnet, isolated worktrees, disjoint files): A charts, B relevance + prefs
  data layer, C brand (logo, landing, footer, methodology).
- Next: review wave 1 diffs + screenshots, merge; wave 2 = dashboard redesign (uses A + B),
  onboarding + Settings prefs + real Garage; wave 3 = car/brand page polish, critique pass.

## Direction

A terminal for collector cars: true-black surfaces, neutral greys, one type system with hard
contrast (mono for labels and tickers, sans for prose, heavy tabular numerals for prices).
Colour appears only as green/red price movement. Density is a feature on wide screens; nothing
decorative that doesn't carry data. Every number traces to a chart beside it.

Rules restated from `AGENTS.md`: monotone palette; green/red only for up/down; changes only via
`marketMetrics` (`changeOver`/`windowOf`); multi-series identity via `seriesPalette`; don't edit
`src/components/ui/*`; no emoji; no new dependencies (none in `approved-deps.txt`).

## Chart spec — `src/components/charts/StockChart.tsx`

One Recharts component behind every time-series chart (headline index, segment indexes, car
page, brand page, compare tray, garage).

- **Data**: `{ t: string /* ISO month */, v: number }[]` for one series, or several keyed series
  for multi-line mode (identity from `seriesPalette`, rebased with `toPercentChange`).
- **Time axis**: numeric x (epoch ms), ticks chosen from the visible span — months under ~8
  months, quarters under ~3 years, years beyond; labels `Mar ’24` / `2024`. Y axis on the right,
  4–5 ticks, compact USD or index level, light grid lines only on y.
- **Crosshair**: vertical + horizontal hairline at the hovered point, a date pill on the x axis
  and a value pill on the y axis, header readout (value, change from window start, date) like
  Robinhood/TradingView. No floating tooltip box in single-series mode.
- **Range buttons**: 1M 3M 6M YTD 1Y 5Y All (`RangeKey` extended; monthly data, so 1M = two
  points). Disabled when history is shorter than the window.
- **Drag**: press-drag across the plot draws a shaded `ReferenceArea` and the header shows the
  change between the two ends (measure); release zooms to that span; double-click or "Reset"
  returns to the range. Touch: drag scrubs the crosshair.
- **Line colour**: up if last ≥ first in the visible window, else down (Robinhood rule). Dashed
  baseline at the window's first value.
- **No focus artifact**: `accessibilityLayer` stays on for keyboard users, but mouse focus never
  draws an outline (`:focus:not(:focus-visible)` rule on `.recharts-wrapper`/`.recharts-surface`),
  no clickable dots, `activeDot` only on hover.
- Smooth hover: no animation, memoised data, `isAnimationActive={false}`.

## Dashboard (wave 2)

```
┌ TopNav: logo · Dashboard · Garage · Auctions ······ ⌘K search · range · account ┐
├──────────────────────────── 12-col grid, gap 16, max 2560 ─────────────────────┤
│ Headline index (8 col, tall StockChart)       │ Watchlist (4 col, rows w/ spark) │
│ Snapshot strip under chart                    │                                  │
├───────────────────────────────────────────────┴──────────────────────────────────┤
│ Movers (gainers | losers, liquid only)  │ Segment indexes (mini charts, click →) │
├──────────────────────────────────────────┴───────────────────────────────────────┤
│ Heat map (full width, tall)                                                       │
├──────────────────────────────────────────────────────────────────────────────────┤
│ Screener (full width, liquidity-ranked default)                                   │
└──────────────────────────────────────────────────────────────────────────────────┘
```
≥1920: index 6 / watchlist 3 / indexes 3. ≥2560: heat map beside screener. 375: one column.
Panels reorderable and hideable (Customize menu); order, pinned indexes, default range and
density persist per user. Mock "ending soon"/news leave the dashboard (they stay labelled on the
Auctions page). Room reserved in the header for natural-language search (AI, out of scope).

## Relevance

`liquidityScore = log(1 + sales_12m) * recency` ranks defaults. Movers require
`MIN_SALES_FOR_RANKING` (raise to 24) and cap absurd windows: a model whose window starts on a
single sale is excluded. Every car row shows a make mark (monogram tile), era (`1986–1991`) and
segment (sports, GT, SUV/4x4, truck, classic, modern exotic) from `src/lib/carContext.ts`.
Interests from onboarding boost matching makes/eras.

## Data model (Supabase, RLS)

`public.user_preferences` — `user_id uuid pk references auth.users on delete cascade`,
`interests_makes text[]`, `interests_eras text[]`, `owns_collector_car text`, `owned_cars text[]`,
`uses text[]`, `budget text`, `onboarded_at timestamptz`, `default_range text`,
`density text`, `layout jsonb` (panel order/hidden), `pinned_indexes text[]`, `updated_at`.
`public.user_watchlists` — `id uuid`, `user_id`, `name`, `model_slugs text[]`, `position int`.
`public.user_garage` — `id uuid`, `user_id`, `model_slug`, `year int`, `purchase_price`,
`purchase_date`, `notes`. Policies: `to authenticated using ((select auth.uid()) = user_id)
with check (same)`; index on `user_id`. Reads/writes via TanStack Query hooks in
`src/lib/preferences.ts`; if the table is missing or the user is signed out, hooks fall back to
localStorage so the UI never breaks. **The migration is written but not applied** — applying it
to production is Braeden's call (one SQL file, additive).

## Onboarding (wave 2)

After first sign-in when `onboarded_at` is null: four screens, one question each, progress bar,
Skip on every screen, "Prefer not to say" where personal. (1) Makes/eras you follow (chips,
multi). (2) Do you own collector cars — no / yes, which (model search). (3) What you use Borsa
for (buying, selling, tracking value, curiosity). (4) Budget band (prefer not to say). Final
screen shows the watchlist and indexes built from the answers. Editable in Settings → Preferences.

## Landing + methodology (wave 1, slice C)

One design system shared with the app: same type, same black, same chart. Sections: hero (live
index chart + headline number), what you get (three product shots), how the index works (short,
links to the full page), coverage numbers, closing CTA, rich footer (wordmark, Product,
Resources incl. "How the index works", Company, Legal, data-source credit, status line).
Methodology leaves the top nav; it becomes a designed long-form page (sticky table of contents,
formula blocks, live parameter table, chart) reached from the footer and an (i) affordance by the
index on the dashboard.

Landing review (2026-12-10): the page had fallen behind the app. It described three dashboard
crops only, called hourly view refreshes "live" though results arrive daily, never mentioned
research briefs, `/data` or car pages, shipped a large-image share card with no image, and its
Coverage section stayed invisible (its reveal hook mounted before the data and never observed).
All fixed in the landing review PR; references are in the table below.

## AI ideas (out of scope tonight)

Natural-language screener ("air-cooled 911s under $100k rising this year"), per-model explainer
("why the E30 M3 moved"), comps summary on the car page. Header search box is sized to host it.

## Visual study (built-in browser, 2026-12-09)

| Reference | Visual takeaway applied |
|---|---|
| Robinhood Legend (chart widget) | Legend row top-left in small mono (symbol, value, change); right y-axis labels; x labels every ~2–4 weeks; range buttons bottom-left in tiny text (1D 5D 1M 3M YTD 1Y 5Y All); volume bars along the bottom of the plot → Borsa: monthly sales-count bars under price |
| Koyfin (dashboard image grid) | Dense multi-panel grid, 11–12px table text, thin 1px dividers instead of cards, watchlist as a full-height left/right column, tiny sparklines in rows |
| Bloomberg Terminal (image grid) | Black canvas, panels separated by rules not shadows, amber replaced here by our light neutral; command line at top → ⌘K |
| Classic.com (993 market page) | Six-tile stat strip above the chart: Average, Sales count, Dollar volume, Lowest, Top, Most recent — mono numerals; tabs Sales / Mileage / Years / Volume under it; "Follow" as the primary action |
| Hagerty valuation tools | Make → Model → Year breadcrumb drill-down; informational-purposes disclaimer right above the footer |
| Linear (home + footer) | Footer: logo left, five quiet link columns ~13px grey, generous top padding, tiny legal row; hero sits on near-black with product UI as the art |
| Ramp (home + footer) | Left-aligned oversized H1, small mono eyebrow with a live counter chip ("payments processed: $…") → Borsa: "Sales tracked" live chip; one email/CTA row; footer carries dense legal/disclosure text |
| TradingView Supercharts (image search) | Charcoal canvas, top symbol/interval bar, chart fills the centre, watchlist column docked right with dense rows (symbol, last, change) → dashboard watchlist column docked right of the index |
| Mercury (dashboard images) | One huge balance figure top-left with a soft area chart directly beneath, quiet sidebar nav, everything else secondary → hero number + chart pairing on the dashboard and Garage portfolio header |
| Hebbia Matrix (product images) | Dense spreadsheet grid, every cell a fact with a source; column headers small caps → screener as a sourced grid (sales count per row as the "citation") |
| Koyfin (marketing) | Centered serif-free H1 at ~64px, single dark CTA, product frame below — confirms "one CTA, product as hero" |
| Classic.com markets (glossary + API), Auto Care VCdb | A market is at least make + model + generation, optionally split by variant (Make → Model → Generation → Series → Trim); VCdb is Year/Make/Model/Submodel → Borsa: make → model (BaT page) → variant via `model_slug_rules`; car page shows the family as chips and runs the breadcrumb through the parent |
| Classic.com market charts ([guide](https://insights.classic.com/using-market-charts/)), comps ([support](https://support.classic.com/how-to-use-comps)) | Three views per market: five-year sales history, model year (count and average, caution on small samples), mileage (seller-reported, to be read skeptically, broad trends only); comps ranked by a relevance score over taxonomy, attributes, originality, mileage and recency | Car page tabs: comparable sales (sortable; no relevance score, since BaT gives no attributes to score on), price drivers (mileage scatter with median bands and a seller-reported caveat; model years with thin years dimmed) |
| Hagerty Valuation Tools ([about](https://www.hagerty.com/valuationtools/About)) | Make → model → year drill-down; condition #1–#4 values; past-sales records with odometer notes from auction commentary | Comparable sales carry year and mileage per row; no condition grades, since none exist in the data |
| K500 ([index](https://k500.com/the-index), [method](https://k500.com/how-we-calculate-the-index)) | Each dot is one auction sale, with a moving average and its exponential trend drawn over them; values by market sector | Matches the car page's existing sale dots over the rolling median; nothing new taken |

## Dashboard layout editing (2026-12-10)

How products in this space let people arrange a dashboard, and what the Borsa grid took from each.

| Reference | How layout editing works | Applied |
|---|---|---|
| Grafana ([docs](https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/create-dashboard/)) | Dashboards are read-only until Edit; Custom layout is a 24-column grid, panels drag by the header and resize from the corner, neighbours shift to make room; an Auto grid alternative sizes panels itself | Separate edit mode ("Arrange"), header as drag handle, a row boundary grows and pushes everything below down |
| Datadog ([blog](https://www.datadoghq.com/blog/datadog-dashboards/)) | Widgets snap to the grid on drag and resize; dropping on an adjacent widget swaps the two; slightly-too-big drops shrink neighbours; high-density mode lays halves side by side on wide screens | Drop on the middle of a panel swaps; a separate wide-screen (1920+) default |
| Koyfin ([My Dashboards](https://www.koyfin.com/help/mydashboards-myd/)) | Blank or template dashboards; widgets resizable and draggable; colour groups link widgets | Panels keep their linkage through one shared window, unchanged |
| TradingView ([resizing charts](https://www.tradingview.com/blog/en/resizing-charts-inside-a-layout-31152/)) | Multi-chart layouts are preset tilings; drag a chart's side to resize, which moves the shared border; double-click a border to reset | Resizing moves the shared edge: one panel grows, its neighbours shrink, no gaps |
| Bloomberg Launchpad, IBKR TWS ([layouts](https://investors.interactivebrokers.com/en/index.php?f=22033)) | Launchpad is a per-user arrangement of windows across monitors; TWS locks layouts by default "to avoid inadvertent moving" | Normal mode is static: nothing listens for drags outside edit mode |
| i3 / Hyprland (tiling window managers) | Windows always tile the screen; dragging a border resizes both sides; dropping a window on another's edge splits it, on its centre swaps | Every operation keeps a perfect tiling; edge drops split the target, the mover's old space is absorbed by its neighbours |
| react-grid-layout 2.x, gridstack 14, dnd-kit | RGL is the standard React grid (used by Grafana, Kibana's early versions, Metabase, AWS CloudWatch): absolute positioning from a measured width, vertical compaction, corner resize. gridstack is framework-agnostic DOM code with a thin React wrapper. dnd-kit is drag primitives only (no grid, resize or compaction) | Built on CSS grid with a ~400-line pure engine (`src/lib/dashboardGrid.ts`) instead: no width measurement or layout shift when static, tiling rules RGL does not have (shared-edge resize, split drops), and no new dependency |

## References — fintech and AI-native products
Evidence note: fetched pages return text only (no pixels). Sites that blocked fetch (Bloomberg, Classic.com, BaT, Hagerty, Perplexity, Fiscal.ai, Carta, Robinhood product page) are covered from search results, marked (search). Visual claims are limited to what the text revealed.

### 1. Reference table

| Site | Screen studied | What to borrow | Link |
|---|---|---|---|
| Ramp | Homepage | One-line declarative H1 ("Time is money. Save both."), email field plus single CTA in hero, customer-logo row under it, footer with disclosures block | https://ramp.com |
| Mercury | Homepage | Mega-menu nav grouped by product; "Launch demo" beside "Open account" (try-before-signup); plain-language compliance disclaimer in footer | https://mercury.com |
| Brex | Homepage | Proof-point line ("35,000+ companies") directly under H1; segment links (startup / mid-size / enterprise) as the only navigation after hero | https://www.brex.com |
| Rogo | Homepage | Mockups show real work objects (deal tables, credit-usage chart) rather than abstract art; footer certification badge strip (SOC 2, ISO) | https://rogo.com/ |
| Hebbia | Homepage, Matrix | Spreadsheet grid as hero: rows = entities, columns = fields, each cell links to its source; dark-mode toggle above grid. Map to Borsa: rows = models, columns = metrics, cells cite auction counts | https://www.hebbia.com |
| AlphaSense | Homepage | Footer with Trust Center link and legal row (cookie prefs, privacy, terms); "Take the Tour" secondary CTA. Negative: stock video imagery, no UI | https://www.alpha-sense.com |
| Koyfin | Homepage / dashboards | Watchlist sidebar to drag tickers into a dashboard; one-click add of dashboard elements; color-theme switch; "vs Bloomberg/FactSet" comparison pages in footer | https://www.koyfin.com |
| TradingView | Homepage | Market modules stacked (indices, stocks, crypto) each with quote list and "See all"; footer data-provider credits (source attribution); "$0 forever, no credit card" under CTA | https://www.tradingview.com |
| Robinhood Legend | Layouts and widgets help | Drag-and-drop widgets, up to 8 saved layouts, templates, widget linking (change symbol in one, all update) | https://robinhood.com/us/en/support/articles/layouts-on-legend |
| Public | Homepage | Specific numbers in hero chips (rates, funding time ~5 min); onboarding promise stated up front; regulatory disclosure footer | https://public.com |
| Carta | Investor dashboard (search) | Portfolio dropdown, estimated value, latest transactions; sticky table headers on scroll; one-page exportable company report | https://carta.com/product-updates/unified-portfolio-view/ |
| Addepar | Homepage | Product cards with a one-line outcome ("Turn portfolio questions into trusted insights"). Negative: stat counters rendering as 0 | https://addepar.com |
| Perplexity Finance | Dashboard (search) | Market overview, S&P sector heatmap, gainers/losers, short AI "why it moved" notes with sources; stock tabs Overview / Financials / Earnings / Historical; named data providers | https://coldiq.com/university/perplexity/perplexity-finance |
| Fiscal.ai (FinChat) | Charts/dashboards (search) | Peer benchmarking, event markers over price chart, separate-Y-axis toggle, "Add to dashboard" button on every chart | https://www.wallstreetzen.com/blog/finchat-io-fiscal-ai-review/ |
| Stripe | Homepage | Oversized stat anchors ($1.9T, 99.999%); dashboard-card mockups (billing card, usage meter); region selector in footer | https://stripe.com |
| Linear | Homepage | "Fig" captions on mockups; real issue/backlog UI as the hero art; monospace for IDs; testimonial block as page closer | https://linear.app |
| Vercel | Homepage (thin text) | Low-evidence row: copy is terse, product-first, docs-style "Start here" structure | https://vercel.com |
| Anthropic | Homepage | Dated announcement cards with small tags; sentence-case headlines; quiet footer with mission line; editorial, not marketing, tone | https://www.anthropic.com |
| Cursor | Homepage | Single dominant "Download" CTA; footer certification row; dense but ordered mega-menu | https://cursor.com |
| Bloomberg | Terminal UX posts (search) | Command line on every window; Launchpad as persistent workspace; consistency rule (same conventions everywhere); gradual change over redesign | https://www.bloomberg.com/ux/2020/08/11/consistency-more-than-just-a-buzzword/ |
| Daloopa | Homepage (search) | Cited, traceable figures as the pitch; "data your AI can trust" framing; coverage count as proof | https://daloopa.com |
| Wealthfront / Betterment | Onboarding (search) | Wealthfront: risk questionnaire yielding a 1-10 score; Betterment: goal-first, short quiz that suggests goals. Borrow goal-first, 4-6 questions | https://support.wealthfront.com/hc/en-us/articles/209353586-How-did-you-create-the-questionnaire-to-determine-my-risk-score |
| Raycast | First-run flow (search) | Import existing setup; progressive disclosure; permission asks only when relevant | https://www.raycast.com/changelog/macos/0-59 |
| Arc | Onboarding (search) | Guided demo of the AI feature rather than a cold drop; game-pacing; counter-example: forced account step | https://www.deceptive.design/articles/arc-browser-s-pushy-account-requirements |
| Sentry | Dashboards docs | Widget library plus builder; Big Number / Table / Line / Markdown widget types; global filters; clone built-in dashboards | https://docs.sentry.io/product/dashboards/widget-builder/ |
| PostHog | Dashboards docs | Named tile groups, text-card annotations, save dashboard as template | https://posthog.com/docs/product-analytics/dashboards.md |
| Hagerty Valuation Tools | Price guide (search) | Four condition grades (#1 Concours to #4 Fair) as the core valuation vocabulary; published methodology; show value per grade, not one number | https://www.hagerty.com/valuation-tools/classic-car-collector |
| Classic.com | Market charts (search) | Sales History chart with 50-day SMA and zoom slider; Year and Mileage breakdown charts; summary stats (avg, count, volume, low/top); "Follow Market"; embeds | https://www.classic.com/blog/using-market-charts/ |
| Bring a Trailer | Results page (search; site blocks fetch) | Results page filters: search, sold-only, year range, time frame; bid count, reserve status, mileage as row fields. Known pipeline source | https://apify.com/jongoose/bring-a-trailer-scraper |
| Hagerty Market Rating | Monthly market report (search; site blocks fetch) | One 0–100 headline built from weighted, named components (auction and private-sale activity, valuation momentum, insured values, correlated financials) with a stated reading guide (40–50 flat, above 80 hyper-demand); a short paragraph on what moved it. Borrow: one headline figure, components named, a legend for what the number means | https://www.hagerty.com/ |
| Knight Frank Wealth Report (KFLII) | Luxury investment index write-up (search) | Headline year-on-year figure first, then one short paragraph per asset class; ten-year cumulative figure beside the annual one; source attributed inline under each chart (classic cars sourced to HAGI). Borrow: number first, prose second, source on every chart | https://www.knightfrank.com/wealthreport |
| Classic.com | Market pages and half-year market report (search; site blocks fetch) | Per-market summary row (median, sold count, sell-through), sales-history chart, recent and top sales lists, "Follow market"; generation pages act as the single-marque tracker (no Porsche-only tracker with comparable depth was found). Borrow: same block order on every market, top sales with links to the lot | https://www.classic.com/ |
| Koyfin | Research and news panes (search) | Reports open in a pane beside the chart rather than replacing it; tabs per document type; dense, print-light layout. Borrow: brief as a document page with a shareable URL and a print view | https://www.koyfin.com/ |
| Koyfin | Homepage, full text (fetched 2026-12-10) | Hero, then use-case cards, then a Data Coverage section with counts in the copy (securities, screener filters, countries), one block per feature, testimonials, closing CTA. "Sign up for free" is the only primary CTA, repeated in nav, hero and close. Borrow: coverage stated as counts, one section per real feature | https://www.koyfin.com/ |
| TradingView | Homepage (fetched 2026-12-10, partly) | Live market widgets are the proof on the homepage itself; "$0 forever, no credit card" under the CTA; data-provider credits in the footer. Borrow: live figures over claims, credit the source | https://www.tradingview.com/ |
| Hagerty Valuation Tools | Landing and about pages (search) | States coverage (vehicles covered), update cadence (quarterly), how values are made, and that it is not financial advice; use-case pages for buyers, sellers and collectors; alerts on followed cars. Borrow: cadence and method stated plainly, "not advice" line | https://www.hagerty.com/valuation-tools |
| Classic.com | About and market benchmark pages (search) | Names its sources and their date range (auctions 2014 to date), explains its benchmark and that it does not guarantee any car's value; market reports as the public, shareable layer. Borrow: source and span up front, public reports as the free tier | https://www.classic.com/about |

### 2. Screen-to-reference mapping

- **Landing hero**: Ramp (one declarative H1, email + one CTA), Stripe (oversized stat anchors), Hebbia (real data grid as hero art), Linear ("Fig" captions on real UI). Show the live index number and a real chart; no stock video.
- **Landing review (2026-12-10)**: Koyfin (one section per real feature, coverage as counts), TradingView (live figures as proof, source credit), Hagerty and Classic.com (cadence, sources and span stated, "not advice"). Applied: hero states the real "sales through" date and daily cadence instead of "live"; five product panels cropped from real captures (index, movers, car page, research brief, data quality); coverage counts read from the /data views; public research and data quality linked from hero, header, panels and footer.
- **Landing footer**: AlphaSense (legal row, Trust Center), TradingView (data-source credits), Mercury (plain disclaimer: not an appraiser), Cursor (compact link groups). Add "Data: Bring a Trailer results, hourly refresh".
- **App shell / top nav**: Bloomberg (command line, same conventions on every screen), Koyfin (watchlist rail), Robinhood Legend (symbol linking), Hebbia (dark-mode toggle). Add a Cmd-K search that jumps to any model.
- **Dashboard grid**: Koyfin (drag from sidebar), Sentry (Big Number, Table, Line widgets), PostHog (named tile groups), Perplexity Finance (movers, sector heat map, sourced one-line "why").
- **Stock chart**: Classic.com (sales scatter plus 50-day SMA, zoom slider), Fiscal.ai (event markers, axis toggle), Robinhood Legend (multi-chart linking). Plot hammer prices as dots, median as line.
- **Movers / screener table**: Hebbia Matrix (cells cite sources), Carta (sticky headers), TradingView ("See all" modules). Dense rows, tabular numerals, only the change column colored.
- **Car detail page**: Classic.com (summary stats row, sold listings), Hagerty (value per condition grade), Perplexity (tabs: Overview / Financials / Historical). Add "Follow model".
- **Brand page**: Carta (portfolio-style roll-up table), Koyfin (comparison view), Classic.com (market = make + model + generation).
- **Methodology page**: Hagerty (published method and grade definitions), Daloopa (traceability pitch), Perplexity (named providers), Bloomberg (consistency principle). Worked example with real numbers.
- **Onboarding questionnaire**: Betterment (goal-first, short), Wealthfront (score output), Raycast (import, progressive), Arc (guided demo; avoid forced steps). Ask: which makes, buy or sell or hold, budget band; then pre-build the watchlist.
- **Settings / customization**: Sentry (widget library), Robinhood Legend (saved layouts and templates), PostHog (save as template), Koyfin (themes).
- **Research briefs**: Hagerty Market Rating (one headline figure, named components, a reading guide), Knight Frank KFLII (number first, short paragraph, source under every chart), Classic.com market pages (median, sell-through, top sales in a fixed order), Koyfin (document pane with its own URL). Narrative is templated from the figures shown; the index is withheld where the basket is too thin to quote.
- **Garage (value tracking)**: Carta (holdings, estimated value, latest transactions), Addepar (portfolio outcome cards), Hagerty (value by condition grade), Classic.com ("Follow Market"). Show cost basis vs estimated value with a range, not a point.

### 3. Anti-patterns that read as "mock app" / AI template

1. Placeholder or zero stats (Addepar counters show 0; round fake totals). Use only real, dated figures.
2. Stock video or abstract gradient hero with no product UI (AlphaSense, Hebbia background video). Show the real chart.
3. Unsourced AI blurbs and sentiment chips with no citation. Every claim needs a source link and timestamp (Perplexity, Hebbia cite).
4. Colored status/sentiment badges and green/red used for non-price meaning. Breaks the monotone rule.
5. Uniform rounded-card grids with one icon, one number and a lorem-style caption per card; identical card height regardless of data density. Use dense tables and mixed-size tiles instead.

## Sources

- Anthropic, "Improving frontend design through skills" — https://claude.com/blog/improving-frontend-design-through-skills
- frontend-design skill listing — https://www.skills.sh/anthropics/claude-plugins-official/frontend-design
- Robinhood chart colour rule and baseline — https://robinhood.com/us/en/support/articles/using-charts/
- Period vs range selectors — https://www.syncfusion.com/react-components/react-charts/interactivity ; ChartIQ navigation — https://documentation.chartiq.com/tutorial-Navigation.html
- Recharts focus discussion — https://github.com/recharts/recharts/discussions/4484 ; ReferenceArea API — https://recharts.github.io/api/ReferenceArea
- lightweight-charts licence/attribution (not chosen: no approved dep, attribution requirement) — https://github.com/tradingview/lightweight-charts/blob/master/NOTICE
- Koyfin dashboards (movable/resizable widgets) — https://koyfin.com/help/mydashboards-myd ; compact density — https://www.koyfin.com/help/release-notes/v3-90-compact-table/
- Linear landing structure — https://linear.app ; Vercel — https://vercel.com
- Onboarding surveys (3–5 questions, always skippable, act on every answer) — https://www.appcues.com/blog/user-onboarding-surveys ; progress indicators — https://smashingmagazine.com/2023/04/design-effective-user-onboarding-flow
- Supabase RLS (`(select auth.uid())`, index user_id) — https://supabase.com/docs/guides/database/postgres/row-level-security ; per-user tables — https://supabase.com/docs/guides/auth/managing-user-data ; jsonb guidance — https://supabase.com/docs/guides/database/json
- Full digest: side-session notes `ui-research.md`.
