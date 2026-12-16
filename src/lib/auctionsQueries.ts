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


const STATS_COLUMNS =
  "slug, make, model, year_min, year_max, sales_total, sales_12m, last_sale_date, first_month, monthly_median, monthly_count, parent_slug";
const SALE_COLUMNS = "id, title, year, make, model, sold_price_usd, sold_date, outcome, mileage, url";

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


export async function fetchMarketModels(): Promise<MarketModel[]> {
  return fetchModels();
}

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

export async function fetchCollectorIndex(): Promise<CollectorIndex | null> {
  const { data, error } = await supabase
    .from("collector_car_index")
    .select("month_start, level, constituents, window_sales, max_weight_share, published, provisional")
    .order("month_start");
  if (error) throw error;
  return toCollectorIndex((data ?? []) as CollectorIndexRow[]);
}

export async function fetchIndexSegments(): Promise<SegmentIndex[]> {
  const { data, error } = await supabase
    .from("collector_index_segments")
    .select("segment, month_start, level, constituents, window_sales, published, provisional")
    .order("month_start");
  if (error) throw error;
  return toSegmentIndexes((data ?? []) as SegmentIndexRow[]);
}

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

export async function fetchDormantModel(slug: string): Promise<DormantModel | null> {
  const { data, error } = await supabase
    .from("model_price_stats")
    .select("slug, make, model, year_min, year_max, sales_total, last_sale_date, parent_slug")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return toDormantModel(data as DormantModelRow | null);
}

export async function fetchModelPhoto(slug: string): Promise<ModelPhoto | null> {
  const { data, error } = await supabase
    .from("model_photos")
    .select("slug, image_url, file_page_url, author, licence, licence_url, depicts")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return toModelPhoto(data as ModelPhotoRow | null);
}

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


const STALE_MS = 10 * 60_000;

export const useMarketModels = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: queryKeys.marketModels(), queryFn: fetchMarketModels, staleTime: STALE_MS, enabled });

export const prefetchMarketModels = (queryClient: QueryClient) =>
  queryClient.prefetchQuery({ queryKey: queryKeys.marketModels(), queryFn: fetchMarketModels, staleTime: STALE_MS });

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
