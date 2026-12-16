# 0013. Validate BaT payloads and retry transient failures, without dependencies

- Status: Accepted
- Date: 2026-12-11
- Governed code: `scripts/ingest/http.ts`, `scripts/ingest/bat.ts`

## Context

`scripts/ingest/` reads two undocumented BaT sources ([ADR 0001](0001-ingest-bat-results-feed.md),
[ADR 0009](0009-hourly-live-auction-sync.md)) and writes to Supabase on a schedule. A review
of the scripts against common practice for small batch pipelines found these gaps:

- **Validation:** payloads were cast to TypeScript types and never checked at runtime. One
  item with a missing `sold_text` would have thrown inside `toAuctionRow` and failed the
  whole run. A renamed field would have turned every item into a skipped row, so the run
  would quietly ingest nothing.
- **Retries:**
  - BaT calls retried 429 and 5xx on a fixed 2, 4, 8, 16 s schedule, with no jitter and no
    regard for `Retry-After`.
  - Supabase calls and the live sync's BaT call never retried.
  - No call had a timeout, so a hung socket held the job until the workflow's timeout:
    60 minutes for the daily ingest, 10 for the live sync.
- **Lookups:** one deleted BaT listing failed the daily run. Its listing page returns 404,
  which was not retried and was not caught.

The standard recipe is well established: exponential backoff with full jitter, a cap on
attempts, `Retry-After` honoured, retries only for idempotent requests, a timeout on every
call, and a check at the boundary that fails loudly when the source changes shape. See the
AWS Builders' Library article "Timeouts, retries and backoff with jitter" and RFC 9110 §10.2.3.

The scheduled workflows run the scripts with plain `node`, without `npm install`, which keeps
a run to seconds and leaves no supply chain in the job that holds the service-role key. That
rules out zod, which the manual Cars & Bids importer uses.

## Decision

- **Retries:** every network call in the BaT and Supabase paths goes through
  `fetchWithRetry` (`scripts/ingest/http.ts`). It applies:
  - a 30 s timeout per attempt;
  - five attempts at most;
  - full-jitter backoff from 1 s, capped at 60 s, with `Retry-After` winning when present;
  - retries only on network errors, timeouts, 408, 429 and 5xx.

  Every request it covers is safe to repeat:
  - BaT reads;
  - upserts on `auctions.url` or `live_auctions.bat_listing_id`;
  - the live sync's delete, which uses a fixed `fetched_at` cutoff.
- **Validation:** each BaT item is checked against the fields ingest reads
  (`scripts/ingest/shape.ts`), using a few typed guards rather than a library.
  - `Shape<T>` requires one check per interface field, so the compiler flags a field added
    without a check.
  - A malformed item is dropped and logged.
  - A page where no item matches, or a response whose envelope has changed, throws, so the
    run fails and GitHub emails.
- **Paging:** decisions use the count BaT sent (`received`), not the count that passed
  validation. Otherwise a dropped item could end a walk early.
- **Lookups:** `daily.ts` tolerates a few failed listing-page lookups. It stores those rows
  without a model page; the insert trigger derives make and model from the URL. It gives up
  without writing once more than 10% fail (at least three), which means BaT is down rather
  than a listing being gone.
- **Fixtures:** parsers are tested against payloads captured from BaT and trimmed
  (`scripts/ingest/fixtures/`), as well as hand-written edge cases.

## Consequences

- One bad item no longer costs a run, and a changed feed fails on the first run that sees it.
- A run against a slow or rate-limiting BaT takes longer instead of failing, by at most about
  two minutes of waiting per request.
- The fixtures are a snapshot. They prove the parsers match the feed as it was on
  2026-12-11. The live feed is checked by the scheduled runs themselves: validation throws,
  and the freshness check in `runlog.ts` fails the job.

Left open, because each needs a migration or a new job:

- **Rejected items are only logged.** `ingest_runs` has no `rejected` column, so a slow rise
  in dropped items shows only in Actions logs, which GitHub keeps for 90 days.
- **The `ingest_runs` insert is not retried.** It has no client-generated run id with a
  unique constraint, so a retry after a lost response could log the run twice. A missing
  run row is the lesser harm.
- **`daily.ts` writes once, at the end.** A failure after the lookups loses that run's work.
  It recovers on its own: the next run's three-day window covers the same listings, and
  `existingUrls` skips what is already stored.
- **Backfill progress is local.** It lives in `.cache/bat-backfill.json`, which suits a
  manual run on one machine. A backfill on CI would need the state stored in the database.
- **`sold_date` is the UTC date** of the auction's end. An auction ending after 7 pm US
  Eastern is dated the next day. That makes no difference to monthly medians, and changing
  it would split the series at the change.

## Alternatives considered

- **zod in the scheduled scripts.** It would need `npm ci` in both workflows: tens of seconds
  each run, hourly, and the full dependency tree in the job that holds the secret key. The
  guards here cover twelve fields per source.
- **A staging table and a merge step**, the usual warehouse pattern. The natural-key upserts
  are already idempotent, and the volume (hundreds of rows a day) does not justify the
  moving parts.
- **A scheduled canary that re-captures the fixtures.** The daily run already fails on a
  changed shape, and the brief allowed no new schedules.
