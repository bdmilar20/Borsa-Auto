import { useQuery, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { queryKeys } from "@/lib/queryKeys";
import {
  toDormantModel,
  toMarketModel,
  type AuctionSale,
  type DormantModel,
  type DormantModelRow,
  type MarketModel,
  type MarketSnapshot,
  type ModelStatsRow,
} from "@/lib/marketModel";
import { toCollectorIndex, type CollectorIndex, type CollectorIndexRow } from "@/lib/collectorIndex";
import { toSegmentIndexes, type SegmentIndex, type SegmentIndexRow } from "@/lib/indexSegments";
import { toLiveAuctions, type LiveAuctionFeed, type LiveAuctionRow } from "@/lib/liveAuctions";
import {
  toModelDrivers,
  toPriceModelTerms,
  type ModelDrivers,
  type ModelDriversRow,
  type PriceModelTermRow,
  type PriceModelTerms,
} from "@/lib/priceModel";
import { toModelPhoto, toModelPhotoMap, type ModelPhoto, type ModelPhotoRow } from "@/lib/modelPhotos";

/**
 * Live market data from Supabase.
 *
 * Model-level prices come from the `model_price_stats` materialized view (see
 * `supabase/migrations/20261209024200_model_price_stats.sql`), which aggregates every sold
 * BaT auction into a 60-month series of rolling three-month medians. Individual
 * sales come straight from `auctions`. Pages never call Supabase directly; they
 * use the hooks at the bottom of this file.
 */

const STATS_COLUMNS =
  "slug, make, model, year_min, year_max, sales_total, sales_12m, last_sale_date, first_month, monthly_median, monthly_count, parent_slug";
const SALE_COLUMNS = "id, title, year, make, model, sold_price_usd, sold_date, outcome, mileage, url";

/** PostgREST's default `max-rows`; larger reads are paged. */
const PAGE_SIZE = 1000;

interface SaleRow {
  id: number;
  title: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  sold_price_usd: number | null;
  sold_date: string | null;
  outcome: "sold" | "bid_to" | null;
  mileage: number | null;
  url: string | null;
}

const toSale = (r: SaleRow): AuctionSale | null =>
  r.sold_price_usd && r.sold_date && r.outcome
    ? {
        id: r.id,
        title: r.title,
        year: r.year,
        make: r.make,
        model: r.model,
        soldPrice: r.sold_price_usd,
        soldDate: r.sold_date,
        outcome: r.outcome,
        mileage: r.mileage,
        url: r.url,
      }
    : null;

const toSales = (rows: SaleRow[] | null) =>
  (rows ?? []).map(toSale).filter((s): s is AuctionSale => s !== null);

const isoDaysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function fetchMarketModels(): Promise<MarketModel[]> {
  return fetchModels();
}

/**
 * Models that sold at least `minSales12m` times in the last twelve months,
 * optionally for one make: a brief's mover candidates without every other
 * model's history (417 of 2,674 models at a floor of 24, on 2026-12-10).
 */
export async function fetchActiveModels(minSales12m: number, make?: string): Promise<MarketModel[]> {
  return fetchModels({ minSales12m, make });
}

async function fetchModels(filter: { minSales12m?: number; make?: string } = {}): Promise<MarketModel[]> {
  const rows: ModelStatsRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from("model_price_stats").select(STATS_COLUMNS);
    if (filter.minSales12m !== undefined) query = query.gte("sales_12m", filter.minSales12m);
    if (filter.make !== undefined) query = query.eq("make", filter.make);
    const { data, error } = await query.order("slug").range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as ModelStatsRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows.map(toMarketModel).filter((m): m is MarketModel => m !== null);
}

/** Recent results for one model, newest first, sold and reserve-not-met alike. */
export async function fetchModelSales(slug: string, limit = 50): Promise<AuctionSale[]> {
  const { data, error } = await supabase
    .from("auctions")
    .select(SALE_COLUMNS)
    .eq("model_slug", slug)
    .not("sold_price_usd", "is", null)
    .order("sold_date", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return toSales(data as SaleRow[]);
}

/** The highest hammer prices for a make over the last year. */
export async function fetchTopSales(make: string, limit = 3): Promise<AuctionSale[]> {
  const { data, error } = await supabase
    .from("auctions")
    .select(SALE_COLUMNS)
    .eq("make", make)
    .eq("outcome", "sold")
    .gte("sold_date", isoDaysAgo(365))
    .not("sold_price_usd", "is", null)
    .order("sold_price_usd", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return toSales(data as SaleRow[]);
}

export async function fetchMarketSnapshot(): Promise<MarketSnapshot> {
  const since = isoDaysAgo(365);
  const countOutcome = (outcome: "sold" | "bid_to") =>
    supabase
      .from("auctions")
      .select("id", { count: "exact", head: true })
      .eq("outcome", outcome)
      .gte("sold_date", since);

  const [sold, bidTo, top] = await Promise.all([
    countOutcome("sold"),
    countOutcome("bid_to"),
    supabase
      .from("auctions")
      .select(SALE_COLUMNS)
      .eq("outcome", "sold")
      .gte("sold_date", since)
      .not("sold_price_usd", "is", null)
      .order("sold_price_usd", { ascending: false })
      .limit(1),
  ]);
  for (const r of [sold, bidTo, top]) if (r.error) throw r.error;

  return {
    sales12m: sold.count,
    bidTo12m: bidTo.count,
    topSale: toSales(top.data as SaleRow[])[0] ?? null,
  };
}

/** The headline index: one row per month since the base month, under a hundred rows. */
export async function fetchCollectorIndex(): Promise<CollectorIndex | null> {
  const { data, error } = await supabase
    .from("collector_car_index")
    .select("month_start, level, constituents, window_sales, max_weight_share, published, provisional")
    .order("month_start");
  if (error) throw error;
  return toCollectorIndex((data ?? []) as CollectorIndexRow[]);
}

/**
 * The index family: every segment's full monthly history. Nine segments over
 * about seven years is well under a thousand rows, so it comes in one request
 * and the panel can switch segments without refetching.
 */
export async function fetchIndexSegments(): Promise<SegmentIndex[]> {
  const { data, error } = await supabase
    .from("collector_index_segments")
    .select("segment, month_start, level, constituents, window_sales, published, provisional")
    .order("month_start");
  if (error) throw error;
  return toSegmentIndexes((data ?? []) as SegmentIndexRow[]);
}

/**
 * Auctions running now. `is_vehicle` filters out the parts, signs and
 * memorabilia BaT runs alongside the cars; about 1,000 rows come back, which is
 * one request.
 */
export async function fetchLiveAuctions(): Promise<LiveAuctionFeed> {
  const { data, error } = await supabase
    .from("live_auctions")
    .select(
      "bat_listing_id, url, title, year, make, current_bid, currency, no_reserve, ends_at, country_code, excerpt, fetched_at",
    )
    .eq("is_vehicle", true)
    .order("ends_at");
  if (error) throw error;
  return toLiveAuctions((data ?? []) as LiveAuctionRow[]);
}

/**
 * One model's identity and last sale, for a page whose model has no priced month
 * in the five-year series (`toMarketModel` leaves it out of every list). Null
 * when the slug has no row at all.
 */
export async function fetchDormantModel(slug: string): Promise<DormantModel | null> {
  const { data, error } = await supabase
    .from("model_price_stats")
    .select("slug, make, model, year_min, year_max, sales_total, last_sale_date, parent_slug")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return toDormantModel(data as DormantModelRow | null);
}

/** The price model's weights: seven rows, refitted daily (see `src/lib/priceModel.ts`). */
/** The model's curated, licensed photo, or null when none has been reviewed for it. */
export async function fetchModelPhoto(slug: string): Promise<ModelPhoto | null> {
  const { data, error } = await supabase
    .from("model_photos")
    .select("slug, image_url, file_page_url, author, licence, licence_url, depicts")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return toModelPhoto(data as ModelPhotoRow | null);
}

/** All curated photos in one request (a few hundred short rows), for model lists. */
export async function fetchModelPhotos(): Promise<Map<string, ModelPhoto>> {
  const { data, error } = await supabase
    .from("model_photos")
    .select("slug, image_url, file_page_url, author, licence, licence_url, depicts");
  if (error) throw error;
  return toModelPhotoMap((data ?? []) as ModelPhotoRow[]);
}

export async function fetchPriceModelTerms(): Promise<PriceModelTerms> {
  const { data, error } = await supabase.from("price_model_terms").select("term, coef, se, n");
  if (error) throw error;
  return toPriceModelTerms((data ?? []) as PriceModelTermRow[]);
}

/** One model's mileage weight and attribute mix; null when the model has no stock sales. */
export async function fetchModelDrivers(slug: string): Promise<ModelDrivers | null> {
  const { data, error } = await supabase
    .from("model_price_drivers")
    .select(
      "slug, n_sales, n_miles, ref_miles, mileage_raw, mileage_elasticity, share_manual, share_one_owner, share_long_owned, share_no_reserve, share_foreign_spec, mean_year",
    )
    .eq("slug", slug)
    .limit(1);
  if (error) throw error;
  return toModelDrivers((data?.[0] ?? null) as ModelDriversRow | null);
}

/** A finished auction as the Results tab lists it: hammer price in the sale currency, and in USD when sold in USD. */
export type AuctionResult = Pick<
  Tables<"auctions">,
  | "id"
  | "make"
  | "model"
  | "year"
  | "sold_price"
  | "sold_price_usd"
  | "currency"
  | "sold_date"
  | "bid_count"
  | "has_reserve"
  | "url"
  | "condition_notes"
>;

/**
 * The 20 most recent sales, optionally for one make and within `days` days
 * ("all" for no cutoff). Reserve-not-met results and non-vehicle lots are left
 * out: the tab labels every row a sale and its figure a hammer price.
 */
export async function fetchAuctionResults(make: string, days: string): Promise<AuctionResult[]> {
  let query = supabase
    .from("auctions")
    .select("id, make, model, year, sold_price, sold_price_usd, currency, sold_date, bid_count, has_reserve, url, condition_notes")
    .eq("outcome", "sold")
    .neq("source", "bringatrailer-non-vehicle")
    .order("sold_date", { ascending: false })
    .limit(20);
  if (make !== "all") query = query.ilike("make", `%${make}%`);
  if (days !== "all") {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - parseInt(days));
    query = query.gte("sold_date", cutoff.toISOString().split("T")[0]);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** The view refreshes hourly, so there is nothing to gain from refetching sooner. */
const STALE_MS = 10 * 60_000;

/** Every priced model with its monthly series (~360 KB). `enabled: false` reads the cache only. */
export const useMarketModels = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: queryKeys.marketModels(), queryFn: fetchMarketModels, staleTime: STALE_MS, enabled });

/** Start the market model fetch ahead of need (search intent); a no-op while the cache is fresh. */
export const prefetchMarketModels = (queryClient: QueryClient) =>
  queryClient.prefetchQuery({ queryKey: queryKeys.marketModels(), queryFn: fetchMarketModels, staleTime: STALE_MS });

/** See `fetchDormantModel`; only asked once the priced models have loaded without `slug`. */
export const useDormantModel = (slug: string, enabled: boolean) =>
  useQuery({ queryKey: queryKeys.dormantModel(slug), queryFn: () => fetchDormantModel(slug), staleTime: STALE_MS, enabled });

export const useModelSales = (slug: string | undefined) =>
  useQuery({
    queryKey: queryKeys.modelSales(slug),
    queryFn: () => fetchModelSales(slug as string),
    enabled: Boolean(slug),
    staleTime: STALE_MS,
  });

export const useTopSales = (make: string | undefined) =>
  useQuery({
    queryKey: queryKeys.topSales(make),
    queryFn: () => fetchTopSales(make as string),
    enabled: Boolean(make),
    staleTime: STALE_MS,
  });

/**
 * The snapshot's count queries can hit the anon statement timeout on a cold
 * database and succeed seconds later, so retry with backoff instead of failing
 * after React Query's default 3 quick attempts.
 */
export const useMarketSnapshot = () =>
  useQuery({
    queryKey: queryKeys.marketSnapshot(),
    queryFn: fetchMarketSnapshot,
    staleTime: STALE_MS,
    retry: 5,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });

export const useCollectorIndex = () =>
  useQuery({ queryKey: queryKeys.collectorIndex(), queryFn: fetchCollectorIndex, staleTime: STALE_MS });

export const useIndexSegments = () =>
  useQuery({ queryKey: queryKeys.indexSegments(), queryFn: fetchIndexSegments, staleTime: STALE_MS });

/**
 * The sync runs hourly, so refetching sooner gains nothing — but a tab left open
 * all afternoon should not show this morning's auctions, hence the refetch
 * interval and the refetch on focus. The countdowns tick client-side.
 */
export const useLiveAuctions = () =>
  useQuery({
    queryKey: queryKeys.liveAuctions(),
    queryFn: fetchLiveAuctions,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: true,
  });

export const useAuctionResults = (make: string, days: string) =>
  useQuery({ queryKey: queryKeys.auctionResults(make, days), queryFn: () => fetchAuctionResults(make, days) });

/** The weights are refitted once a day, so an hour is already generous. */
const MODEL_STALE_MS = 60 * 60_000;

export const usePriceModelTerms = () =>
  useQuery({ queryKey: queryKeys.priceModelTerms(), queryFn: fetchPriceModelTerms, staleTime: MODEL_STALE_MS });

export const useModelDrivers = (slug: string | undefined) =>
  useQuery({
    queryKey: queryKeys.modelDrivers(slug),
    queryFn: () => fetchModelDrivers(slug as string),
    enabled: Boolean(slug),
    staleTime: MODEL_STALE_MS,
  });

/** Curated by hand and changed by migration only, so it never goes stale in a session. */
/** Photos change only by migration, so one fetch serves the whole session. */
export const useModelPhotos = () =>
  useQuery({
    queryKey: queryKeys.modelPhotos(),
    queryFn: fetchModelPhotos,
    staleTime: Infinity,
  });

export const useModelPhoto = (slug: string | undefined) =>
  useQuery({
    queryKey: queryKeys.modelPhoto(slug),
    queryFn: () => fetchModelPhoto(slug as string),
    enabled: Boolean(slug),
    staleTime: Infinity,
  });
