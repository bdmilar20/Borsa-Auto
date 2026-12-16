# 0009. Sync live auctions hourly from BaT's auctions page

- Status: Accepted
- Date: 2026-12-09
- Governed code: `scripts/ingest/live.ts`, `src/lib/liveAuctions.ts`

## Context

`https://bringatrailer.com/auctions/` server-renders every running listing (about 1,150)
into one embedded JSON variable. One request, no key, about three seconds to sync. The
`listings-filter` endpoint used for results serves completed auctions only.

The repository is private, and GitHub Actions bills private repositories a minimum of one
minute per job against 2,000 free minutes a month.

## Decision

- `scripts/ingest/live.ts` full-syncs the page into `live_auctions`: upsert everything,
  then delete rows not seen in this run (those auctions ended).
- It runs **hourly** (`.github/workflows/live-auctions.yml`). The UI shows the sync time,
  so an hour-old bid is labelled rather than presented as live.
- Lots without a `year` are not vehicles (BaT sets it on cars only); a generated
  `is_vehicle` column catches the rest. The frontend reads `is_vehicle = true` only.
- Cards link out to BaT. Bid history and comments are not in this feed.

## Consequences

- About 720 Actions minutes a month. Every 30 minutes would cost about 1,440 and leave too
  little for the daily ingest and CI. If the repository becomes public, Actions minutes
  are free and the interval can drop.
- A live listing cannot yet be joined to its model page: `keyword_pages` in this feed are
  numeric IDs, not slugs.

## Alternatives considered

- BaT's live-bid push channel: real-time, but needs a long-running process this project
  does not host.
- A paid data API: the free tier of the one evaluated caps at 20 rows.
