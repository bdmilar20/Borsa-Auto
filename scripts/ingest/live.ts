
import { parseArgs } from "node:util";
import { USER_AGENT, decodeEntities } from "./bat.ts";
import { fetchWithRetry } from "./http.ts";
import { dailyIngestOverdue, fetchFreshness, finishRun, lastRun, type RunReport } from "./runlog.ts";
import { either, isBoolean, isNumber, isString, nullable, validItems, type Shape } from "./shape.ts";
import { targetFromEnv, type SupabaseTarget } from "./supabase.ts";

const AUCTIONS_URL = "https://bringatrailer.com/auctions/";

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

export function parseLivePayload(html: string): LiveListing[] {
  const match = html.match(/var auctionsCurrentInitialData\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!match) throw new Error("auctionsCurrentInitialData not found: BaT changed the auctions page.");
  const data = JSON.parse(match[1]) as { items?: unknown };
  if (!Array.isArray(data.items)) throw new Error("auctionsCurrentInitialData has no items array.");
  return validItems(data.items, LIVE_SHAPE, "auctionsCurrentInitialData").valid;
}

export function makeFromUrl(url: string, makeSlugs: Map<string, string>): string | null {
  const slug = url.replace(/\/+$/, "").split("/").pop() ?? "";
  const body = slug.replace(/^(18|19|20)\d{2}-/, "");
  for (const [makeSlug, make] of makeSlugs) {
    if (body === makeSlug || body.startsWith(`${makeSlug}-`)) return make;
  }
  return null;
}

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
  pairs.sort((a, b) => b[0].length - a[0].length);
  return new Map(pairs);
}

export const slugifyMake = (make: string): string =>
  make.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function toLiveRow(
  item: LiveListing,
  makeSlugs: Map<string, string>,
  fetchedAt: Date,
): LiveAuctionRow | null {
  if (!item.active || !item.id || !item.url?.startsWith("https://") || !item.timestamp_end) return null;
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
    thumbnail_url: item.thumbnail_url?.split("?")[0] ?? null,
    country_code: item.country_code,
    excerpt: item.excerpt ? decodeEntities(item.excerpt).slice(0, 500) : null,
    fetched_at: fetchedAt.toISOString(),
  };
}

async function upsertLive(target: SupabaseTarget, rows: LiveAuctionRow[]): Promise<void> {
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

export async function deleteStale(target: SupabaseTarget, fetchedAt: Date): Promise<number> {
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

  if (rows.length === 0) throw new Error("No running auctions on the page; nothing written or removed.");
  await upsertLive(target, rows);
  counts.inserted = rows.length;
  counts.removed = await deleteStale(target, fetchedAt);
  console.log(`upserted ${rows.length}, removed ${counts.removed} that had ended`);
  return true;
}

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

if (import.meta.filename === process.argv[1]) {
  const { values: args } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  process.exitCode = await runLive({ dryRun: args["dry-run"] });
}
