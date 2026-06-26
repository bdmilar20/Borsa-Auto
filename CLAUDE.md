# Borsa Auto — Claude Code Context

## Project Overview
Borsa Auto is a Bloomberg-style market intelligence platform for collector and classic cars. It treats collector cars as financial assets — stock-style price tracking, auction data, and analytics. Think Robinhood meets Hagerty Price Guide.

**Live URL:** https://borsa-auto.vercel.app  
**GitHub:** https://github.com/bdmilar20/Borsa-Auto (private)  
**Owner:** Braeden Milar (bdmilar05@gmail.com)

---

## UI Design Principles
- **Inspiration:** Flighty (stark black/white hierarchy) + Robinhood (bold numbers, single accent color, minimal decoration)
- Dark theme throughout
- Bold price numbers as the hero element on every screen
- Single accent color — no decoration for decoration's sake
- Data density over empty space

---

## Tech Stack

### Frontend
- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS (dark theme)
- shadcn/ui + Radix UI (component library)
- Recharts (charts/graphs)
- React Router v6 (routing)
- TanStack React Query (data fetching — use this for ALL Supabase queries)

### Backend / Infrastructure
- **Supabase** — database + auth + RLS
- **Vercel** — hosting + CI/CD (auto-deploys on push to main)
- **Apify** — runs BaT scraper on schedule
- **Make.com** — automation pipeline (Apify webhook → Supabase upsert)

---

## Environment Variables
Set in Vercel and in local `.env`:
```
VITE_SUPABASE_URL=https://djriaznvhxxpmguupaui.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key from Supabase dashboard>
```

The Supabase client is already configured at:
`src/integrations/supabase/client.ts`

---

## Supabase Project
- **Project ID:** `djriaznvhxxpmguupaui`
- **URL:** `https://djriaznvhxxpmguupaui.supabase.co`
- **Region:** us-east-2

### Database Schema

#### `auctions` (primary data table — live data from BaT)
| Column | Type | Notes |
|---|---|---|
| id | bigint | auto-increment (auctions_id_seq) |
| car_model_id | bigint | FK → car_models.id (nullable) |
| make | text | parsed from URL slug |
| model | text | parsed from URL slug |
| year | bigint | parsed from URL slug |
| sold_price | bigint | final sale price |
| sold_price_usd | bigint | USD equivalent |
| mileage | bigint | nullable |
| url | text | UNIQUE constraint — used as upsert key |
| photo_url | text | hero image |
| sold_date | date | auction end date |
| has_reserve | boolean | inverted from BaT's noReserve field |
| reserve_met | boolean | |
| bid_count | bigint | |
| location | text | countryCode from BaT |
| condition_notes | text | nullable |
| matching_numbers | boolean | nullable |
| original_engine | boolean | nullable |
| repainted | boolean | nullable |
| modified | boolean | nullable |
| high_mileage | boolean | nullable |
| full_history_docs | boolean | nullable |
| source | text | hardcoded "bringatrailer" |
| currency | text | default "USD" |
| raw_payload | jsonb | full BaT response |
| created_at | timestamptz | default now() |

#### `car_models`
Editorial reference table for makes/models. Not yet populated. Planned for generation/chassis classification layer.

#### `price_history`
Time-series price data per car model. Not yet populated. Planned for market index charts.

#### `market_indexes`
Aggregate market index data (e.g. Hagerty indexes). Not yet populated.

#### `similar_cars`
Car similarity relationships. Not yet populated.

#### `value_impact_factors`
Condition/spec factors that affect price. Not yet populated.

### RLS Policies
- `auctions`: public SELECT enabled (anon key can read)
- All other tables: RLS enabled, no read policies set yet (returns zero rows on anon key)

---

## Data Pipeline

### Flow
```
Apify (BaT scraper) → webhook on run complete → Make.com → Supabase upsert
```

### Apify
- Actor: `parseforge/bringatrailer-auctions-scraper`
- Start URL: `https://bringatrailer.com/auctions/results/`
- Max items: 25 per run
- Memory: 512MB
- Webhook configured: fires to Make on "Run succeeded"

### Make.com
- Scenario ID: `5342118`
- Scenario name: "BaT → Supabase Pipeline"
- Team ID: `2146135`
- Webhook URL: `https://hook.us2.make.com/ox8fvg3nn87p6eerxcs1mx03p0jsvkia`
- Flow: Custom Webhook → Apify Get Dataset Items → Supabase Upsert a Record
- Supabase connection ID: `9327921`
- Apify connection ID: `9327766`

### Known Data Quirks
- BaT's `year` field returns `0` from ParseForge — parse from URL slug or title
- `make` and `model` also return null — parsed from URL slug via SQL regex
- `has_reserve` requires inverted logic: `if(noReserve, false, true)`
- Non-car items occasionally slip through (e.g. luggage listings) — null make/model is correct behavior
- "Mercedes Benz Sl550" model parsing splits incorrectly from URL — known issue, fix later

---

## Vercel
- **Project ID:** `prj_CPcP4IfsTsRd9POKCeJ2dBANeCe5`
- **Team ID:** `team_5LJRCZY7Dahr0J1ATZo8L0OV`
- **Team slug:** `bdmilar20s-projects`
- Auto-deploys on push to `main` branch

---

## Current State
- Frontend is live at borsa-auto.vercel.app but **still running on mock data** from `src/data/mockData.ts`
- 25 real auction records are in the `auctions` table
- The next major milestone is replacing mock data imports with live Supabase queries

### Mock Data Location
`src/data/mockData.ts` — all components currently import from here

### How to Replace Mock Data
Use TanStack React Query for all data fetching. Pattern:
```typescript
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'

const { data, isLoading } = useQuery({
  queryKey: ['auctions'],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('auctions')
      .select('*')
      .order('sold_date', { ascending: false })
      .limit(20)
    if (error) throw error
    return data
  }
})
```

---

## Available MCP Connectors
Claude Code has access to these external connectors for direct tool use:

| Connector | What it can do |
|---|---|
| **Supabase** | Run SQL, apply migrations, list tables, deploy edge functions |
| **Vercel** | List deployments, get build logs, fetch runtime logs, get project info |
| **GitHub** | Read repo, create PRs, manage issues, push files |
| **Make** | Read/update scenario blueprints, list scenarios, manage webhooks |
| **Apify** | Run actors, fetch dataset items, get run status |
| **Google Drive** | Read/write docs and files |
| **Gmail** | Read/send email |
| **Google Calendar** | Read/create events |
| **Spotify** | Search and play music |

---

## Monetization Model (Planned)
Modular subscription — users pay only for features they want rather than flat tiers. Target communities: r/classiccars, r/porsches, r/JDM, enthusiast forums.

---

## Planned Data Sources (Future)
- Hagerty Price Guide (primary market index reference)
- Cars and Bids (JS-rendered SPA — requires paid Apify actor)
- RM Sotheby's
- Gooding & Company
- Mecum
- Bonhams

---

## Key Decisions & History
- Cars & Bids was abandoned as initial scraping source — JS-rendered SPA, no free scraper
- BaT chosen: WordPress/server-side rendered, 230k+ completed auctions, enthusiast audience overlap
- Make HTTP module can't scrape JS-rendered sites — that's why Apify is used
- Lovable.dev was used for initial scaffolding — now transitioning to Claude Code for all development
- Schema-before-scraping discipline: always audit and fix schema before running scraper
- RLS enabled with no policies = silent zero-row returns — always check before frontend wiring
