# Data sources beyond Bring a Trailer

Borsa Auto runs on one source: Bring a Trailer's public results endpoint (~278k auctions).
This page records every other realistic source of collector-car auction results, what it
would take to use each one, and who to ask. Researched 2026-12-10 from each company's own
site (contact pages, terms, robots.txt, press pages). Contacts are only ones the company
publishes. None were guessed.

**Constraint:** the project stays free. Paid data plans are out. The route is permission:
ask each venue for an export, feed or API in exchange for visible credit and a link back.

## Summary

| Source | What it has | Access route today | Terms on data use | Official contact | Recommendation |
|---|---|---|---|---|---|
| **Cars & Bids** | ~44k closed auctions with sale price, end date, mileage, reserve flag (measured 2026-12-09) | Internal API, request-signed per session. No public API | Terms ban scraping and reuse "for any … purpose not expressly authorized"; permission requests go to legal@ | `legal@carsandbids.com` (terms page names it for content-permission requests) | **Ask first.** Best second source: same US online format as BaT. Importer already exists (`scripts/ingest/`, see PROJECT.md) and needs only an approved export |
| **Collecting Cars** | ~58k listing URLs in public sitemaps; UK/EU/AU online auctions | Pages sit behind a Cloudflare fingerprint check. No API | Terms explicitly prohibit scraping, crawlers or API extraction "without the prior written consent of Collecting Cars", even though robots.txt says `Allow: /` | `legal@collectingcars.com` (terms page). Web form at `/contact` also exists | **Ask.** Only realistic source of European online prices |
| **PCARMARKET** | Porsche-focused online auctions, public results page | No API | Terms forbid using the site "to … spider, crawl, or scrape" it. robots.txt `use=reference, ai-train=no` | **Form only**: https://www.pcarmarket.com/contact (text below) | **Ask via form.** Niche but deep for Porsche |
| **Hemmings** | Hemmings Auctions results (US online) plus classifieds | No API. Cloudflare on pages | robots.txt allows crawling with `use=reference`. Marketplace user agreement has no scraping clause | `auctions@hemmings.com` (contact page, Auctions dept.) | **Ask.** Second US online venue |
| **Mecum** | Largest US live-auction house by volume; results online per lot | No API | Terms ban "page scraping, spider, or other automated device … or any similar or equivalent manual process" | **Form only**: https://www.mecum.com/contact-us/ (subject "Marketing Partnerships") | **Ask via form.** High volume, mid-market US |
| **RM Sotheby's** | High-end live auctions worldwide, lot results by sale | No API | No data-use terms located; site content copyright reserved | `pressoffice@rmsothebys.com` (contact page, "Media") | **Ask.** Top of market |
| **Gooding Christie's** | Pebble Beach, Amelia, Scottsdale, London results | No API | Site terms reviewed; no data-licensing route published | `goodinginfo@christies.com` (contact page; Gooding is now part of Christie's) | **Ask.** Top of market, low volume |
| **Bonhams Cars** | Live sales (Goodwood, Quail, Monaco…) plus The Market online platform | No API | Website conditions: no reproduction "without our prior written consent" | `Morgan.Potts@bonhams.com`: listed as **Press** on Bonhams' own press releases | **Ask.** European and veteran-car coverage |
| **Broad Arrow** (Hagerty-owned) | Live and private sales, Monterey, Amelia | No API | No data-use terms located | `info@broadarrowauctions.com` (contact page) | **Ask**, or fold into the Hagerty ask |
| **Barrett-Jackson** | Largest no-reserve sales in the US; owns ClassicCars.com | No API. Main site behind a Cloudflare bot challenge | Not reviewable (challenge page) | `media@barrett-jackson.com` (company media page, azure.barrett-jackson.com/Media/Home) | **Ask.** No-reserve results are a clean price signal |
| **Hagerty** | Valuation Tools: values by condition for 40k+ vehicles, 15+ years of history; owns Broad Arrow and Hagerty Marketplace | No public API. Commercial valuations are a paid subscription | Site terms forbid data mining and robots | `press@hagerty.com` (newsroom) | **Ask** for a non-commercial grant. Don't buy |
| **CLASSIC.COM** | Normalized results across 300+ dealers and auctions | No read API (its developer docs are for venues pushing lots *in*). **Free embeddable charts** at /embed (5-year max) | Terms ban scraping without "express prior written consent". Partners page invites **Data Partnerships** | `insight@classic.com` (partners page) | **Ask. Highest leverage:** one yes covers many venues. Embeds are a permitted fallback today |
| **Old Cars Data** | ~275k completed auctions from 2018 across BaT, C&B, Hemmings, PCARMARKET, Collecting Cars, Mecum, RM, Gooding, Bonhams, Broad Arrow and more; REST + MCP | API key. Free tier = 20 latest auctions only (no history); $49 / $199 per month for history | Commercial use tied to paid plan. Data retention after cancelling unknown | `support@oldcarsdata.com` (site footer) | **Ask** for student/non-commercial access. Do not subscribe |
| **conceptcarz** | Auction results archive by event, back to the early 2000s, many houses | No API | robots.txt blocks only named bots. Photos are licensed per manufacturer | `dan@conceptcarz.com` (contact page; Dan Vaughan) | **Ask.** Long history for back-filling |
| **Glenmarch** | Aggregated results from the major live houses, UK-based | No API. Site behind a Cloudflare bot challenge | Not reviewable (challenge page) | `admin@glenmarch.com` (the only address on its privacy policy) | **Ask.** Europe-heavy aggregator |

### Also found (not pursued tonight)

- **AutoHunter, All Collector Cars, duPont REGISTRY Live, The MB Market, Car & Classic,
  PistonHeads:** smaller online venues that Old Cars Data also covers. If the Old Cars Data or
  CLASSIC.COM ask succeeds, these come along with it.
- **The Market (Bonhams):** Bonhams' online platform (themarket.co.uk). Covered by the Bonhams
  ask.
- **ClassicCars.com:** owned by Barrett-Jackson. Mostly classifieds (asking prices, not
  results), so it is not a price source.
- **eBay Motors:** has a public API, but sold-price data (Marketplace Insights) is restricted
  to approved partners, and asking prices are not results.
- **Sports Car Market / Hagerty price guides:** paid publications. Ruled out.

## Why permission, not scraping

The earlier pass (2026-12-09) measured the technical barriers. Cars & Bids signs every API
request, and Collecting Cars, Hemmings and Mecum gate pages on a browser fingerprint. It
concluded that robots.txt `Allow: /` made those three a question of tooling, not legality.
**Tonight's terms review corrects that for two of them.** Collecting Cars requires prior
written consent for any automated collection, and Mecum's terms forbid scraping outright.
robots.txt is a crawler courtesy. The terms of use are the contract. So every venue except
BaT needs a yes before it goes into the database.

## Outreach

Email drafts sit in Braeden's Gmail (drafts only, none sent) for every source with a
published address. Subject on each: *Data access for a student market-data project*.

Two sources take only a web form. Paste the text below.

### PCARMARKET: https://www.pcarmarket.com/contact

Subject: **Other**

> Hi PCARMARKET team. I'm Braeden Milar, a finance student who likes cars, markets and
> code. I'm building Borsa Auto (https://borsa-auto.vercel.app), a free, non-commercial site
> that tracks collector-car prices like a stock terminal. It runs only on Bring a Trailer
> results today. Your terms rule out scraping, so I'm asking directly. Porsches are among the most-traded
> cars on the site, and PCARMARKET results would make those charts far more complete. Would
> you share historical results as an export, feed or API? Year, model, sale price, date and
> sold status is plenty. I'd credit PCARMARKET on every chart that uses the data and link back
> to each lot. I'm not charging for anything. Thanks, Braeden

### Mecum: https://www.mecum.com/contact-us/

Subject: **Marketing Partnerships**

> Hi Mecum team. I'm Braeden Milar, a finance student who likes cars, markets and code. I'm
> building Borsa Auto (https://borsa-auto.vercel.app), a free, non-commercial site that
> tracks collector-car prices like a stock terminal. It runs only on Bring a Trailer results
> today. Your terms rule out scraping, so I'm asking directly. Mecum sells more collector cars than
> almost anyone, and your results would show the mid-market that online auctions miss. Would you
> share historical results as an export, feed or API? Year, make, model, hammer price, date
> and sold status is plenty. I'd credit Mecum on every chart that uses the data and link back
> to each lot. I'm not charging for anything. Thanks, Braeden

## Priority if replies come in

1. **CLASSIC.COM** or **Old Cars Data**: either one covers most venues in one format.
2. **Cars & Bids**: the importer is already built. Only the approved export is missing.
3. **Collecting Cars**: the first non-US prices.
4. Everything else, as it comes.

Each yes needs a row in `source` (today hard-coded `"bringatrailer"`), a model mapping into
the BaT slug identity (see `src/lib/marketModel.ts`), and a visible credit line wherever
the data is drawn.
