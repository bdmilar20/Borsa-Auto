import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import {
  toDataAsOf,
  toFreshness,
  toFunnel,
  toMakeCoverage,
  toMetrics,
  toYearCoverage,
  type FreshnessRow,
  type DataAsOf,
  type FreshnessSource,
  type Funnel,
  type FunnelRow,
  type MakeCoverageSummary,
  type MakeRow,
  type MetricRow,
  type QualityMetrics,
  type YearCoverage,
  type YearRow,
} from "@/lib/dataQuality";

/**
 * Reads for the public /data page. The views aggregate a materialized
 * classification of every result (refreshed daily), so each read is a few
 * hundred rows at most; freshness is a live function call.
 */

export interface DataQuality {
  funnel: Funnel;
  years: YearCoverage[];
  makes: MakeCoverageSummary;
  currencies: { currency: string; n: number }[];
  metrics: QualityMetrics;
  freshness: FreshnessSource[];
}

const must = <T,>({ data, error }: { data: T | null; error: unknown }): T => {
  if (error) throw error;
  return data as T;
};

export async function fetchDataQuality(): Promise<DataQuality> {
  const [funnel, years, makes, currencies, metrics, freshness] = await Promise.all([
    supabase.from("data_quality_funnel").select("stage, n, priced_flag_disagrees, reason_disagrees"),
    supabase.from("data_quality_by_year").select("sale_year, results, sold, priced, indexed"),
    supabase.from("data_quality_by_make").select("make, results, sold, priced, rule_matched, first_year, last_year"),
    supabase.from("data_quality_currencies").select("currency, n").order("n", { ascending: false }),
    supabase.from("data_quality_metrics").select("key, value"),
    supabase.rpc("data_freshness"),
  ]);
  return {
    funnel: toFunnel(must(funnel) as FunnelRow[]),
    years: toYearCoverage(must(years) as YearRow[]),
    makes: toMakeCoverage(must(makes) as MakeRow[]),
    currencies: ((must(currencies) ?? []) as { currency: string | null; n: number }[]).map((c) => ({
      currency: c.currency ?? "Unknown",
      n: Number(c.n),
    })),
    metrics: toMetrics(must(metrics) as MetricRow[]),
    freshness: toFreshness((must(freshness) ?? []) as FreshnessRow[]),
  };
}

export const useDataQuality = () =>
  useQuery({ queryKey: queryKeys.dataQuality(), queryFn: fetchDataQuality, staleTime: 5 * 60_000 });

/**
 * The footer's "Data as of" line. Same live function as the /data page's
 * freshness table, read on its own so the footer never waits on the heavier views.
 */
export const useDataAsOf = () =>
  useQuery({
    queryKey: queryKeys.dataFreshness(),
    queryFn: async (): Promise<DataAsOf | null> =>
      toDataAsOf(toFreshness((must(await supabase.rpc("data_freshness")) ?? []) as FreshnessRow[])),
    staleTime: 5 * 60_000,
  });
