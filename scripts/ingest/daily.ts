// Adds auctions that ended recently. pg_cron runs it every morning through
// the `ingest` Edge Function (ADR 0015); .github/workflows/ingest.yml runs it
// by hand, for example with a longer look-back.
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/daily.ts [--days=3]
//
// Walks the unfiltered results feed back to the cutoff, skips listings already
// stored, and looks up each new listing's model page so make and model match
// the backfill's naming.
//
// An Edge Function run stops after a time budget (it has 150 seconds of wall
// clock) and leaves the rest of the new listings for the next call: listings
// already stored are skipped, so successive calls finish the day's work.
//
// Every run writes a job summary and an `ingest_runs` row (see runlog.ts), and
// fails when the newest sale in the database is more than FRESHNESS_MAX_DAYS
// (default 3) old, so a run that succeeds but adds nothing still raises GitHub's
// failed-run email.

import { parseArgs } from "node:util";
import {
  MAX_PER_PAGE,
  fetchListingModel,
  fetchListingsPage,
  fetchModelDirectory,
  sleep,
  toAuctionRow,
  type BatListing,
} from "./bat.ts";
import { fetchFreshness, finishRun, isStale, maxDaysFromEnv, type RunReport } from "./runlog.ts";
import { existingUrls, targetFromEnv, upsertAuctions, type SupabaseTarget } from "./supabase.ts";

const REQUEST_INTERVAL_MS = 1200;

/** Listing pages that may fail to load before a run gives up: a few are deleted listings, more is an outage. */
const maxLookupFailures = (listings: number) => Math.max(3, Math.ceil(listings * 0.1));

type Counts = Pick<RunReport, "fetched" | "inserted" | "skipped"> & { remaining?: number };

export interface DailyOptions {
  /** Days to look back; 1 to 60. */
  days?: number;
  /** Stop looking up listings after this time (ms since epoch) and store what is done. */
  deadline?: number;
  env?: NodeJS.ProcessEnv;
}

async function ingest(target: SupabaseTarget, days: number, deadline: number, counts: Counts): Promise<void> {
  const cutoff = Date.now() / 1000 - days * 86_400;

  const recent: BatListing[] = [];
  for (let page = 1; ; page++) {
    await sleep(REQUEST_INTERVAL_MS);
    const { items, received } = await fetchListingsPage([], page);
    recent.push(...items.filter((i) => i.timestamp_end >= cutoff));
    const oldest = items.at(-1)?.timestamp_end ?? 0;
    if (received < MAX_PER_PAGE || oldest < cutoff) break;
  }
  counts.fetched = recent.length;

  const stored = await existingUrls(target, recent.map((i) => i.url));
  const fresh = recent.filter((i) => !stored.has(i.url));
  counts.skipped = recent.length - fresh.length;
  counts.inserted = 0;
  console.log(`${recent.length} listings ended since the cutoff, ${fresh.length} new`);
  if (fresh.length === 0) return;

  const directory = await fetchModelDirectory();
  const models = new Map(directory.map((m) => [`${m.makeSlug}/${m.modelSlug}`, m]));
  const rows = [];
  let lookupFailures = 0;
  for (const [index, item] of fresh.entries()) {
    if (Date.now() >= deadline) {
      counts.remaining = fresh.length - index;
      break;
    }
    await sleep(REQUEST_INTERVAL_MS);
    // A listing BaT has since removed 404s. Store it without a model page (the
    // insert trigger derives make and model from the URL) rather than failing
    // the run, unless so many fail that BaT itself is down.
    const model = await fetchListingModel(item.url, models).catch((err: unknown) => {
      lookupFailures++;
      console.warn(`No model page for ${item.url}: ${err instanceof Error ? err.message : String(err)}`);
      if (lookupFailures > maxLookupFailures(fresh.length)) {
        throw new Error(`${lookupFailures} listing pages failed to load; nothing written.`);
      }
      return null;
    });
    const row = toAuctionRow(item, model);
    if (row) rows.push(row);
  }

  // Count what the table kept, not what was sent: the insert trigger drops
  // lots with no model year, and BaT lists a few dozen of those a day.
  const kept = await upsertAuctions(target, rows, "merge");
  counts.inserted = kept;
  // Listings toAuctionRow rejects and rows the trigger drops count as skipped.
  counts.skipped += fresh.length - (counts.remaining ?? 0) - kept;
  console.log(
    `Sent ${rows.length} rows (${rows.filter((r) => !r.model).length} without a model page); ` +
      `stored ${kept}, ${rows.length - kept} dropped as non-vehicle lots.`,
  );
}

/**
 * Runs one ingest and records it. Returns the process exit code: 0 on success.
 * Called by the direct run below and by the `ingest` Edge Function.
 */
export async function runDaily({ days = 3, deadline = Infinity, env = process.env }: DailyOptions = {}): Promise<number> {
  const startedAt = new Date();
  const maxDays = maxDaysFromEnv("FRESHNESS_MAX_DAYS", 3, env);
  let target: SupabaseTarget | null = null;
  const counts: Counts = {};
  try {
    // A bad value would make the cutoff NaN, and the loop would walk BaT's whole feed.
    if (!(days > 0 && days <= 60)) throw new Error(`days must be between 1 and 60, got "${days}".`);
    target = targetFromEnv(env);
    await ingest(target, days, deadline, counts);
    const latest = (await fetchFreshness(target)).latestSaleDate;
    const finishedAt = new Date();
    const stale = isStale(latest, finishedAt, maxDays);
    const { remaining, ...report } = counts;
    return finishRun(target, {
      job: "daily",
      startedAt,
      finishedAt,
      status: stale ? "stale" : "succeeded",
      ...report,
      latestAuctionDate: latest,
      note: stale
        ? `Stale: the newest sale is ${latest ?? "missing"}, more than ${maxDays} days ago. BaT closes auctions daily, so the feed or the ingest has stopped delivering.`
        : remaining
          ? `Partial: time budget reached with ${remaining} new listings left for the next run.`
          : undefined,
    });
  } catch (err) {
    console.error(err);
    return finishRun(target, {
      job: "daily",
      startedAt,
      finishedAt: new Date(),
      status: "failed",
      fetched: counts.fetched,
      inserted: counts.inserted,
      skipped: counts.skipped,
      note: `Failed: ${err instanceof Error ? err.message : String(err)}`.split("\n")[0],
    });
  }
}

// Importable by the Edge Function; only the direct run parses arguments.
if (import.meta.filename === process.argv[1]) {
  const { values: args } = parseArgs({ options: { days: { type: "string", default: "3" } } });
  process.exitCode = await runDaily({ days: Number(args.days) });
}
