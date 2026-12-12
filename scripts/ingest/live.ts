// Syncs the auctions running right now on Bring a Trailer into `live_auctions`.
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/live.ts [--dry-run]
//
// pg_cron runs it hourly through the `ingest` Edge Function (ADR 0015);
// .github/workflows/live-auctions.yml runs it by hand.
//
// BaT's auctions page server-renders every running listing into a
// `var auctionsCurrentInitialData` object — about 1,200 of them — so one
// request is the entire live set. That makes each run a full sync: upsert what
// the payload holds, delete what it no longer holds (those auctions ended).
// `listings-filter`, which the results ingest posts to, returns completed
// auctions only and cannot do this.
//
// Nothing here feeds prices or indexes. A running auction has a high bid, not a
// price; it reaches `auctions` only after it settles, through `daily.ts`.
//
// Every run writes a job summary and an `ingest_runs` row (see runlog.ts). It
// fails when the page yields no running auctions, and about once a day when the
// daily results ingest has stopped succeeding (dailyIngestOverdue).

import { parseArgs } from "node:util";
import { USER_AGENT, decodeEntities } from "./bat.ts";
import { fetchWithRetry } from "./http.ts";
import { dailyIngestOverdue, fetchFreshness, finishRun, lastRun, type RunReport } from "./runlog.ts";
import { either, isBoolean, isNumber, isString, nullable, validItems, type Shape } from "./shape.ts";
import { targetFromEnv, type SupabaseTarget } from "./supabase.ts";

const AUCTIONS_URL = "https://bringatrailer.com/auctions/";

/** The payload fields this ingest reads. BaT sends many more. */
interface LiveListing {
  id: number;
  url: string;
  title: string;
  year: string | number | null;
  current_bid: number | null;
  currency: string | null;
  noreserve: boolean;
  timestamp_end: number | null;
  thumbnail_url: string | null;
  country_code: string | null;
  excerpt: string | null;
  active: boolean;
}

const LIVE_SHAPE: Shape<LiveListing> = {
  id: isNumber,
  url: isString,
  title: isString,
  year: nullable(either(isString, isNumber)),
  current_bid: nullable(isNumber),
  currency: nullable(isString),
  noreserve: isBoolean,
  timestamp_end: nullable(isNumber),
  thumbnail_url: nullable(isString),
  country_code: nullable(isString),
  excerpt: nullable(isString),
  active: isBoolean,
};

export interface LiveAuctionRow {
  bat_listing_id: number;
  url: string;
  title: string;
  year: number | null;
  make: string | null;
  current_bid: number | null;
  currency: string;
  no_reserve: boolean;
  ends_at: string;
  thumbnail_url: string | null;
  country_code: string | null;
  excerpt: string | null;
  fetched_at: string;
}

/**
 * Pulls the embedded listings out of the auctions page.
 *
 * The object is assigned to a `var` and terminated by `};` at the end of its
 * line, which is what bounds the match — the payload itself contains `}` and
 * `;` inside strings, so a lazy match to the first `}` would truncate it.
 */
export function parseLivePayload(html: string): LiveListing[] {
  const match = html.match(/var auctionsCurrentInitialData\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!match) throw new Error("auctionsCurrentInitialData not found: BaT changed the auctions page.");
  const data = JSON.parse(match[1]) as { items?: unknown };
  if (!Array.isArray(data.items)) throw new Error("auctionsCurrentInitialData has no items array.");
  return validItems(data.items, LIVE_SHAPE, "auctionsCurrentInitialData").valid;
}

/**
 * The make named in a listing URL, matched against makes already in `auctions`.
 *
 * A listing slug reads `2019-porsche-911-speedster-110`: a year, then the make,
 * then the model, then BaT's disambiguating counter. Makes are matched longest
 * first so "Land Rover" wins over a hypothetical "Land", and "Alfa Romeo" is not
 * read as "Alfa". Returns null rather than guessing: an unmatched make leaves
 * the row unlinked, which the UI handles, whereas a wrong one sends the reader
 * to another brand's page.
 */
export function makeFromUrl(url: string, makeSlugs: Map<string, string>): string | null {
  const slug = url.replace(/\/+$/, "").split("/").pop() ?? "";
  const body = slug.replace(/^(18|19|20)\d{2}-/, "");
  for (const [makeSlug, make] of makeSlugs) {
    if (body === makeSlug || body.startsWith(`${makeSlug}-`)) return make;
  }
  return null;
}

/**
 * Makes already seen in the data, as URL-slug -> display name, longest slug first.
 *
 * Read from `model_price_stats` (one row per model, a couple of thousand) rather
 * than `auctions` (a quarter of a million): PostgREST caps a response at
 * `max-rows`, and selecting `make` from `auctions` returns the first thousand
 * rows in no particular order, which in practice is three or four makes.
 */
export async function fetchKnownMakes(target: SupabaseTarget): Promise<Map<string, string>> {
  const names = new Set<string>();
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetchWithRetry(
      `${target.url}/rest/v1/model_price_stats?select=make&make=not.is.null&limit=${PAGE}&offset=${offset}`,
      { headers: { apikey: target.secretKey } },
    );
    if (!res.ok) throw new Error(`Supabase select makes failed: HTTP ${res.status} ${await res.text()}`);
    const page = (await res.json()) as { make: string }[];
    for (const row of page) names.add(row.make);
    if (page.length < PAGE) break;
  }
  const pairs = [...names].map((make) => [slugifyMake(make), make] as const);
  // Longest first so a make that prefixes another ("Alfa" vs "Alfa Romeo") cannot win.
  pairs.sort((a, b) => b[0].length - a[0].length);
  return new Map(pairs);
}

/** BaT's listing slugs lower-case and hyphenate the make: "Mercedes-Benz" -> "mercedes-benz". */
export const slugifyMake = (make: string): string =>
  make.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function toLiveRow(
  item: LiveListing,
  makeSlugs: Map<string, string>,
  fetchedAt: Date,
): LiveAuctionRow | null {
  // url must be https (live_auctions_url_https): skip the row rather than fail the batch.
  if (!item.active || !item.id || !item.url?.startsWith("https://") || !item.timestamp_end) return null;
  // BaT runs non-vehicle lots alongside the cars — signs, seats, luggage, a
  // pinball machine, a horse-drawn Portland cutter — and sets `year` on the
  // vehicles only. Across a full page that separated 1,068 cars from 68 lots
  // with no misses, so a missing year is the cheapest reliable "not a car".
  // `live_auctions.is_vehicle` catches the rest (an engine or a set of wheels
  // whose title does carry a year).
  const year = Number(item.year);
  if (!Number.isInteger(year) || year <= 1885) return null;
  return {
    bat_listing_id: item.id,
    url: item.url,
    title: decodeEntities(item.title ?? ""),
    year,
    make: makeFromUrl(item.url, makeSlugs),
    current_bid: typeof item.current_bid === "number" && item.current_bid > 0 ? item.current_bid : null,
    currency: item.currency || "USD",
    no_reserve: Boolean(item.noreserve),
    ends_at: new Date(item.timestamp_end * 1000).toISOString(),
    // Strip BaT's CDN resize query so the same photo is one URL run to run.
    thumbnail_url: item.thumbnail_url?.split("?")[0] ?? null,
    country_code: item.country_code,
    excerpt: item.excerpt ? decodeEntities(item.excerpt).slice(0, 500) : null,
    fetched_at: fetchedAt.toISOString(),
  };
}

async function upsertLive(target: SupabaseTarget, rows: LiveAuctionRow[]): Promise<void> {
  // One request per 500 rows keeps the body well inside PostgREST's limits.
  for (let i = 0; i < rows.length; i += 500) {
    const res = await fetchWithRetry(`${target.url}/rest/v1/live_auctions?on_conflict=bat_listing_id`, {
      method: "POST",
      headers: {
        apikey: target.secretKey,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
    if (!res.ok) throw new Error(`Supabase upsert failed: HTTP ${res.status} ${await res.text()}`);
  }
}

/**
 * Removes rows this run did not write.
 *
 * Deleting by `fetched_at` rather than by id list keeps the request small and
 * needs no knowledge of what is already stored: every surviving auction was
 * just stamped with this run's timestamp, so anything older has ended or been
 * withdrawn.
 */
async function deleteStale(target: SupabaseTarget, fetchedAt: Date): Promise<number> {
  // Safe to retry: a repeat deletes nothing more, because the cutoff is fixed.
  const res = await fetchWithRetry(
    `${target.url}/rest/v1/live_auctions?fetched_at=lt.${encodeURIComponent(fetchedAt.toISOString())}`,
    {
      method: "DELETE",
      headers: { apikey: target.secretKey, Prefer: "return=representation" },
    },
  );
  if (!res.ok) throw new Error(`Supabase delete failed: HTTP ${res.status} ${await res.text()}`);
  return ((await res.json()) as unknown[]).length;
}

async function sync(target: SupabaseTarget, dryRun: boolean, counts: Partial<RunReport>): Promise<boolean> {
  const res = await fetchWithRetry(AUCTIONS_URL, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`BaT auctions page failed: HTTP ${res.status}`);
  const items = parseLivePayload(await res.text());

  const makeSlugs = await fetchKnownMakes(target);
  // One timestamp for the whole run: it is both the row stamp and the delete cutoff.
  const fetchedAt = new Date();
  const rows = items
    .map((item) => toLiveRow(item, makeSlugs, fetchedAt))
    .filter((row): row is LiveAuctionRow => row !== null);

  const unmatched = rows.filter((r) => !r.make).length;
  console.log(`${items.length} listings on the page, ${rows.length} active, ${unmatched} without a known make`);
  counts.fetched = items.length;
  counts.skipped = items.length - rows.length;

  if (dryRun) {
    console.log("dry run: nothing written");
    console.log(rows.slice(0, 3));
    return false;
  }

  // An empty set would delete every stored auction; BaT always has hundreds running.
  if (rows.length === 0) throw new Error("No running auctions on the page; nothing written or removed.");
  await upsertLive(target, rows);
  counts.inserted = rows.length;
  counts.removed = await deleteStale(target, fetchedAt);
  console.log(`upserted ${rows.length}, removed ${counts.removed} that had ended`);
  return true;
}

/**
 * Runs one sync and records it. Returns the process exit code: 0 on success.
 * Called by the direct run below and by the `ingest` Edge Function, which
 * pg_cron invokes hourly (ADR 0015).
 */
export async function runLive({ dryRun = false, env = process.env }: { dryRun?: boolean; env?: NodeJS.ProcessEnv } = {}): Promise<number> {
  const startedAt = new Date();
  let target: SupabaseTarget | null = null;
  const counts: Partial<RunReport> = {};
  try {
    target = targetFromEnv(env);
    if (!(await sync(target, dryRun, counts))) return 0;
    const [freshness, lastStale] = await Promise.all([fetchFreshness(target), lastRun(target, "live", "stale")]);
    const finishedAt = new Date();
    const overdue = dailyIngestOverdue(freshness.resultsIngestAt, lastStale, finishedAt);
    return finishRun(target, {
      job: "live",
      startedAt,
      finishedAt,
      status: overdue ? "stale" : "succeeded",
      ...counts,
      latestAuctionDate: freshness.latestSaleDate,
      note: overdue ?? undefined,
    });
  } catch (err) {
    console.error(err);
    return finishRun(target, {
      job: "live",
      startedAt,
      finishedAt: new Date(),
      status: "failed",
      ...counts,
      note: `Failed: ${err instanceof Error ? err.message : String(err)}`.split("\n")[0],
    });
  }
}

// Importable for tests; only the direct run does any work.
if (import.meta.filename === process.argv[1]) {
  const { values: args } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  process.exitCode = await runLive({ dryRun: args["dry-run"] });
}
