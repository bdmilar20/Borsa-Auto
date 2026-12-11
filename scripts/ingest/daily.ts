// Adds auctions that ended recently. Meant to run once a day (see
// .github/workflows/ingest.yml).
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/daily.ts [--days=3]
//
// Walks the unfiltered results feed back to the cutoff, skips listings already
// stored, and looks up each new listing's model page so make and model match
// the backfill's naming.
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

const { values: args } = parseArgs({ options: { days: { type: "string", default: "3" } } });
const days = Number(args.days);
// A bad value would make the cutoff NaN, and the loop would walk BaT's whole feed.
if (!(days > 0 && days <= 60)) throw new Error(`--days must be between 1 and 60, got "${args.days}".`);

/** Listing pages that may fail to load before a run gives up: a few are deleted listings, more is an outage. */
const maxLookupFailures = (listings: number) => Math.max(3, Math.ceil(listings * 0.1));

type Counts = Pick<RunReport, "fetched" | "inserted" | "skipped">;

async function ingest(target: SupabaseTarget, counts: Counts): Promise<void> {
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
  for (const item of fresh) {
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
  counts.skipped += fresh.length - kept;
  console.log(
    `Sent ${rows.length} rows (${rows.filter((r) => !r.model).length} without a model page); ` +
      `stored ${kept}, ${rows.length - kept} dropped as non-vehicle lots.`,
  );
}

async function main(): Promise<number> {
  const startedAt = new Date();
  const maxDays = maxDaysFromEnv("FRESHNESS_MAX_DAYS", 3);
  let target: SupabaseTarget | null = null;
  const counts: Counts = {};
  try {
    target = targetFromEnv();
    await ingest(target, counts);
    const latest = (await fetchFreshness(target)).latestSaleDate;
    const finishedAt = new Date();
    const stale = isStale(latest, finishedAt, maxDays);
    return finishRun(target, {
      job: "daily",
      startedAt,
      finishedAt,
      status: stale ? "stale" : "succeeded",
      ...counts,
      latestAuctionDate: latest,
      note: stale
        ? `Stale: the newest sale is ${latest ?? "missing"}, more than ${maxDays} days ago. BaT closes auctions daily, so the feed or the ingest has stopped delivering.`
        : undefined,
    });
  } catch (err) {
    console.error(err);
    return finishRun(target, {
      job: "daily",
      startedAt,
      finishedAt: new Date(),
      status: "failed",
      ...counts,
      note: `Failed: ${err instanceof Error ? err.message : String(err)}`.split("\n")[0],
    });
  }
}

process.exitCode = await main();
