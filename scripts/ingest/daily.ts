// Adds auctions that ended recently. Meant to run once a day (see
// .github/workflows/ingest.yml).
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/daily.ts [--days=3]
//
// Walks the unfiltered results feed back to the cutoff, skips listings already
// stored, and looks up each new listing's model page so make and model match
// the backfill's naming.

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
import { existingUrls, targetFromEnv, upsertAuctions } from "./supabase.ts";

const REQUEST_INTERVAL_MS = 1200;

const { values: args } = parseArgs({ options: { days: { type: "string", default: "3" } } });

async function main() {
  const target = targetFromEnv();
  const cutoff = Date.now() / 1000 - Number(args.days) * 86_400;

  const recent: BatListing[] = [];
  for (let page = 1; ; page++) {
    await sleep(REQUEST_INTERVAL_MS);
    const { items } = await fetchListingsPage([], page);
    recent.push(...items.filter((i) => i.timestamp_end >= cutoff));
    const oldest = items.at(-1)?.timestamp_end ?? 0;
    if (items.length < MAX_PER_PAGE || oldest < cutoff) break;
  }

  const stored = await existingUrls(target, recent.map((i) => i.url));
  const fresh = recent.filter((i) => !stored.has(i.url));
  console.log(`${recent.length} listings ended since the cutoff, ${fresh.length} new`);
  if (fresh.length === 0) return;

  const directory = await fetchModelDirectory();
  const models = new Map(directory.map((m) => [`${m.makeSlug}/${m.modelSlug}`, m]));
  const rows = [];
  for (const item of fresh) {
    await sleep(REQUEST_INTERVAL_MS);
    const row = toAuctionRow(item, await fetchListingModel(item.url, models));
    if (row) rows.push(row);
  }

  await upsertAuctions(target, rows, "merge");
  console.log(`Wrote ${rows.length} rows (${rows.filter((r) => !r.model).length} without a model page).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
