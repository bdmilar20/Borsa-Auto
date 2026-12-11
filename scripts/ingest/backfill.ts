// Walks every BaT model page and loads its completed auctions into Supabase.
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/backfill.ts [--dry-run] [--limit-models=N]
//
// Progress is checkpointed to .cache/bat-backfill.json, so an interrupted run
// resumes from the next unfinished model. --dry-run writes NDJSON to .cache/
// instead of the database.

import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import {
  MAX_PER_PAGE,
  fetchKeywordPages,
  fetchListingsPage,
  fetchModelDirectory,
  sleep,
  toAuctionRow,
  type BatModel,
} from "./bat.ts";
import { targetFromEnv, upsertAuctions } from "./supabase.ts";

/** Pause between BaT requests. Keeps the run to well under one request a second. */
const REQUEST_INTERVAL_MS = 1200;
/** BaT stops returning items past this offset for any single query. */
const QUERY_ITEM_CAP = 10_000;
const CACHE_DIR = ".cache";
const STATE_FILE = `${CACHE_DIR}/bat-backfill.json`;
const DRY_RUN_FILE = `${CACHE_DIR}/bat-backfill.ndjson`;

interface State {
  done: string[];
  /** Models with more history than one query can reach. */
  truncated: Record<string, number>;
}

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    "limit-models": { type: "string" },
  },
});

const limitModels = args["limit-models"] === undefined ? undefined : Number(args["limit-models"]);
if (limitModels !== undefined && !(Number.isInteger(limitModels) && limitModels > 0)) {
  throw new Error(`--limit-models must be a positive whole number, got "${args["limit-models"]}".`);
}

const keyOf = (m: BatModel) => `${m.makeSlug}/${m.modelSlug}`;

async function loadState(): Promise<State> {
  let raw: string;
  try {
    raw = await readFile(STATE_FILE, "utf8");
  } catch (error) {
    // No state yet means a fresh backfill. Anything else (a corrupt or
    // unreadable file) must stop the run rather than silently start over.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { done: [], truncated: {} };
    throw error;
  }
  return JSON.parse(raw) as State;
}

async function main() {
  const dryRun = args["dry-run"];
  const target = dryRun ? null : targetFromEnv();
  await mkdir(CACHE_DIR, { recursive: true });
  const state = await loadState();
  const done = new Set(state.done);

  // Parts and memorabilia pages have no vehicles to price.
  const models = (await fetchModelDirectory()).filter(
    (m) => !m.modelSlug.includes("parts") && !/automobilia/i.test(m.name),
  );
  const pending = models
    .filter((m) => !done.has(keyOf(m)))
    .slice(0, limitModels);
  console.log(`${models.length} models, ${done.size} done, ${pending.length} to fetch`);

  let totalRows = 0;
  for (const [i, model] of pending.entries()) {
    await sleep(REQUEST_INTERVAL_MS);
    const keywordPages = await fetchKeywordPages(model);
    let fetched = 0;
    let reachable = keywordPages.length > 0 ? Infinity : 0;
    for (let page = 1; fetched < reachable; page++) {
      await sleep(REQUEST_INTERVAL_MS);
      const { itemsTotal, received, items } = await fetchListingsPage(keywordPages, page);
      if (page === 1) {
        reachable = Math.min(itemsTotal, QUERY_ITEM_CAP);
        if (itemsTotal > QUERY_ITEM_CAP) state.truncated[keyOf(model)] = itemsTotal;
      }
      if (received === 0) break;
      fetched += received;

      const rows = items.map((item) => toAuctionRow(item, model)).filter((r) => r !== null);
      if (target) await upsertAuctions(target, rows, "ignore");
      else await appendFile(DRY_RUN_FILE, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
      totalRows += rows.length;
      if (received < MAX_PER_PAGE) break;
    }

    done.add(keyOf(model));
    state.done = [...done];
    await writeFile(STATE_FILE, JSON.stringify(state));
    console.log(`[${i + 1}/${pending.length}] ${model.name}: ${fetched} listings`);
  }

  console.log(`Wrote ${totalRows} rows.`);
  const truncated = Object.entries(state.truncated);
  if (truncated.length > 0) {
    console.log("Models capped at 10,000 listings (split these into sub-model pages):");
    for (const [key, total] of truncated) console.log(`  ${key}: ${total}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
