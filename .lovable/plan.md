# Borsa — Collector Car Market Intelligence App

## Overview

A dark, data-rich collector car market intelligence app inspired by Flighty and Robinhood aesthetics. Bloomberg-grade data presented with taste — pure black backgrounds, stark white typography hierarchy, green/red price movement, amber accents, and zero decorative elements.

## Design System

- **Background**: #09090B, **Surface**: #111113, **Border**: #1E1E22
- **Text**: #FAFAFA primary, #71717A secondary, #3F3F46 muted
- **Up**: #22C55E, **Down**: #EF4444, **Accent**: #F59E0B (amber)
- **Typography**: Inter/system-ui. Hero numbers 32–48px/600. Section labels 11px/500/ALL CAPS/0.08em tracking. Body 14px/400.
- **Cards**: #111113, 1px #1E1E22 border, 12px radius, no shadows, hover border #2E2E34
- **Charts**: Recharts, zero grid lines, zero axis labels, 2px stroke, 8% opacity area fill, dark tooltips

## Pages

### 1. Dashboard (`/dashboard`) — Main screen

- **Left sidebar** (220px, fixed, #0C0C0E): Logo "Bourse" + tachometer icon, nav items (Dashboard, Search, Live Auctions, My Garage, Heat Map) with amber left-bar active indicator, bottom avatar + "Free Plan" + amber "Upgrade" link
- **Top bar**: Full-width search input, notification bell + avatar
- **Market Movers**: 4 cards (911 SC, Land Cruiser 80, 308 GTS, S2000) with hero price, delta, and tiny sparkline
- **Market Screener table**: 15 rows, sortable columns (Make+Model, Years, Avg Price, 3mo%, 6mo%, 1yr%, Volume, Sparkline trend). Row click → `/car/:id`
- **Right panel** (300px): "ENDING SOON" with 3 live auction cards + "TRENDING" pill tags

### 2. Car Detail (`/car/:id`)

- Breadcrumb + hero row (car name left, current avg price right with delta)
- Full-width Recharts AreaChart (5yr monthly data, green line + 8% fill, dark tooltip)
- Time range pills: 3M/6M/1Y/3Y/5Y
- Content tabs: Price History | Auction Results (12-row table) | Market Analysis (3 metric cards + analyst text)
- **Right panel**: Value Estimator card (range + point estimate + deal/premium thresholds), Cost of Ownership card, Value Factors horizontal bar chart, "Add to My Garage" amber button + "Set Price Alert" outline button

### 3. My Garage (`/garage`)

- Header with total portfolio value ($247,300) in green + delta
- Portfolio stacked area chart (24mo, 3 car lines)
- 3-column car card grid (placeholder image, value, delta, acquired date)
- "+ Add a Car" dashed button → modal with form fields (Year, Make, Model, Mileage, Condition dropdown, Purchase Price, Date Acquired)

### 4. Heat Map (`/heatmap`)

- CSS grid treemap: 14 car makes, cell color by performance (green shades for gains, gray for flat, red for decline), size by volume
- Time filter tabs: 6M / 1Y / 3Y
- Hover tooltip with make + change + auction count

### 5. Live Auctions (`/auctions`)

- Filter bar: Make dropdown, Price Range slider, Status toggle (ALL/LIVE/ENDING SOON/SOLD)
- 3-column auction card grid (12 cards): placeholder image, LIVE/SOLD badge, car name, current bid hero number, time left in amber, bid count, heart/watch toggle

### 6. Plans Modal

- Triggered by sidebar "Upgrade" link
- Modal over dark backdrop: title, subtitle, 8 feature toggle rows (switch + name + price)
- Sticky bottom: live-updating total, amber "Start free trial →" button

## Data Layer

- `src/data/mockData.ts`: 15+ cars with 60-point price histories, 12 auctions, 3 garage cars with monthly values, 14 makes for heatmap with multi-timeframe data

## Routing & Navigation

- React Router v6 with all routes
- Sidebar nav with amber active indicator
- Mobile: hamburger toggle for sidebar collapse

## File Structure

- `src/data/mockData.ts` — all mock data
- `src/components/layout/Sidebar.tsx` — fixed sidebar
- `src/components/layout/AppLayout.tsx` — layout wrapper with sidebar + main + optional right panel
- `src/components/dashboard/*` — MarketMovers, ScreenerTable, EndingSoon, TrendingTags
- `src/components/car-detail/*` — PriceChart, AuctionResults, MarketAnalysis, ValueEstimator, CostOfOwnership, ValueFactors
- `src/components/garage/*` — PortfolioChart, GarageCard, AddCarModal
- `src/components/heatmap/*` — TreemapGrid
- `src/components/auctions/*` — AuctionCard, FilterBar
- `src/components/plans/*` — PlansModal
- `src/components/shared/*` — Sparkline, DeltaBadge, LiveBadge, SectionLabel
- Pages: Dashboard, CarDetail, Garage, HeatMap, LiveAuctions