import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchActiveModels } from "@/lib/auctionsQueries";
import type { MarketModel } from "@/lib/marketModel";
import { queryKeys } from "@/lib/queryKeys";
import {
  BRIEF_MIN_ANNUAL_SALES,
  groupMakeIndex,
  groupStats,
  scopeId,
  toBandCounts,
  toTopSales,
  type IndexPoint,
  type MakeIndexRow,
  type PriceBandRow,
  type Scope,
  type ScopeStats,
  type StatsRow,
  type TopSale,
  type TopSaleRow,
} from "@/lib/researchBrief";

/**
 * Reads for /research. Every view is a materialized aggregate refreshed daily
 * at 04:40 UTC (`refresh_research()`), so results stay fresh for an hour here.
 */

const STALE_MS = 60 * 60_000;
const MODEL_STALE_MS = 10 * 60_000;
const PAGE_SIZE = 1000;
const STATS_COLUMNS = "period, period_start, period_end, kind, key, sold, bid_to, median_price, sold_usd, models";

/** The trailing-twelve-month and prior rows for every scope: the research index page. About 110 rows. */
export async function fetchSummaryStats(): Promise<Map<string, ScopeStats>> {
  const { data, error } = await supabase
    .from("research_stats")
    .select(STATS_COLUMNS)
    .in("period", ["ttm", "prior_ttm"]);
  if (error) throw error;
  return groupStats((data ?? []) as StatsRow[]);
}

/** Every period for one scope: monthly rows since 2020 plus ttm and prior. About 90 rows. */
export async function fetchScopeStats(scope: Scope): Promise<ScopeStats | null> {
  const { data, error } = await supabase
    .from("research_stats")
    .select(STATS_COLUMNS)
    .eq("kind", scope.kind)
    .eq("key", scope.key)
    .order("period_start");
  if (error) throw error;
  return groupStats((data ?? []) as StatsRow[]).get(scopeId(scope)) ?? null;
}

/** Make indexes, paged: 46 makes over seven years is a few thousand rows. */
export async function fetchMakeIndexes(makes?: string[]): Promise<Map<string, IndexPoint[]>> {
  const rows: MakeIndexRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let q = supabase
      .from("research_make_index")
      .select("make, month_start, level, constituents, window_sales, published, provisional")
      .order("make")
      .order("month_start")
      .range(from, from + PAGE_SIZE - 1);
    if (makes) q = q.in("make", makes);
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...((data ?? []) as MakeIndexRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return groupMakeIndex(rows);
}

const TOP_COLUMNS = "period, period_start, kind, key, rank, id, slug, make, model, year, title, url, price, sold_date";

/** Ten highest sales: the trailing twelve months, or one calendar month for the market brief. */
export async function fetchTopSales(scope: Scope, month?: string): Promise<TopSale[]> {
  let q = supabase
    .from("research_top_sales")
    .select(TOP_COLUMNS)
    .eq("kind", scope.kind)
    .eq("key", scope.key);
  q = month ? q.eq("period", "month").eq("period_start", month) : q.eq("period", "ttm");
  const { data, error } = await q.order("rank");
  if (error) throw error;
  return toTopSales((data ?? []) as TopSaleRow[]);
}

/** Sold count per fixed price band, as eight numbers. */
export async function fetchPriceBands(scope: Scope, month?: string): Promise<number[]> {
  let q = supabase
    .from("research_price_bands")
    .select("band, sold")
    .eq("kind", scope.kind)
    .eq("key", scope.key);
  q = month ? q.eq("period", "month").eq("period_start", month) : q.eq("period", "ttm");
  const { data, error } = await q;
  if (error) throw error;
  return toBandCounts((data ?? []) as PriceBandRow[]);
}

/** Model slugs in a segment: the models whose movers a segment brief ranks. */
export async function fetchScopeMembers(scope: Scope): Promise<Set<string>> {
  const slugs: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("research_scope_members")
      .select("slug")
      .eq("kind", scope.kind)
      .eq("key", scope.key)
      .order("slug")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    slugs.push(...(data ?? []).flatMap((r) => (r.slug ? [r.slug] : [])));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return new Set(slugs);
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export const useSummaryStats = () =>
  useQuery({ queryKey: queryKeys.research.summary(), queryFn: fetchSummaryStats, staleTime: STALE_MS });

export const useScopeStats = (scope: Scope | null) =>
  useQuery({
    queryKey: queryKeys.research.stats(scope),
    queryFn: () => fetchScopeStats(scope as Scope),
    enabled: Boolean(scope),
    staleTime: STALE_MS,
  });

export const useMakeIndexes = (makes?: string[]) =>
  useQuery({
    queryKey: queryKeys.research.makeIndex(makes),
    queryFn: () => fetchMakeIndexes(makes),
    enabled: makes === undefined || makes.length > 0,
    staleTime: STALE_MS,
  });

export const useResearchTopSales = (scope: Scope | null, month?: string) =>
  useQuery({
    queryKey: queryKeys.research.topSales(scope, month),
    queryFn: () => fetchTopSales(scope as Scope, month),
    enabled: Boolean(scope),
    staleTime: STALE_MS,
  });

export const usePriceBands = (scope: Scope | null, month?: string) =>
  useQuery({
    queryKey: queryKeys.research.bands(scope, month),
    queryFn: () => fetchPriceBands(scope as Scope, month),
    enabled: Boolean(scope),
    staleTime: STALE_MS,
  });

export const useScopeMembers = (scope: Scope | null) =>
  useQuery({
    queryKey: queryKeys.research.members(scope),
    queryFn: () => fetchScopeMembers(scope as Scope),
    enabled: Boolean(scope && scope.kind === "segment"),
    staleTime: STALE_MS,
  });

/**
 * A brief's mover candidates: models selling `BRIEF_MIN_ANNUAL_SALES` a year,
 * for one make when the brief is a make's. `briefMovers` drops every other
 * model anyway, so this fetches one page instead of every model's history.
 * When the dashboard has already loaded every model, those seed the result.
 */
export function useMoverModels(scope: Scope | null) {
  const queryClient = useQueryClient();
  const make = scope?.kind === "make" ? scope.key : undefined;
  const keep = (m: MarketModel) => m.auctionVolume >= BRIEF_MIN_ANNUAL_SALES && (make === undefined || m.make === make);
  return useQuery({
    queryKey: queryKeys.research.moverModels(make),
    queryFn: () => fetchActiveModels(BRIEF_MIN_ANNUAL_SALES, make),
    enabled: Boolean(scope),
    // model_price_stats refreshes hourly, like the dashboard's reads.
    staleTime: MODEL_STALE_MS,
    initialData: () => queryClient.getQueryData<MarketModel[]>(queryKeys.marketModels())?.filter(keep),
    initialDataUpdatedAt: () => queryClient.getQueryState(queryKeys.marketModels())?.dataUpdatedAt,
  });
}
