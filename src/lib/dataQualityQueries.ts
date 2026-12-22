import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import { reportError } from "@/lib/reportError";
import {
  areIngestAlerts,
  hasCounts,
  missingMetrics,
  toCoverageTotals,
  toDataAsOf,
  toFreshness,
  toIngestAlerts,
  toFunnel,
  toMakeCoverage,
  toMetrics,
  toYearCoverage,
  type CoverageTotals,
  type FreshnessRow,
  type DataAsOf,
  type FreshnessSource,
  type IngestAlert,
  type Funnel,
  type FunnelRow,
  type MakeCoverageSummary,
  type MakeRow,
  type MetricRow,
  type QualityMetrics,
  type YearCoverage,
  type YearRow,
} from "@/lib/dataQuality";


export interface DataQuality {
  funnel: Funnel;
  years: YearCoverage[];
  makes: MakeCoverageSummary;
  currencies: { currency: string; n: number }[];
  metrics: QualityMetrics;
  freshness: FreshnessSource[];
  alerts: IngestAlert[] | null;
}

const must = <T,>({ data, error }: { data: T | null; error: unknown }): T => {
  if (error) throw error;
  return data as T;
};

const mustHaveRows = <T extends object>(result: { data: T[] | null; error: unknown }, counts: (keyof T)[] = []): T[] => {
  const rows = must(result);
  if (!rows?.length) throw new Error("The data quality report came back empty");
  if (!hasCounts(rows, counts)) throw new Error("The data quality report came back incomplete");
  return rows;
};

const mustHaveMetrics = (result: { data: MetricRow[] | null; error: unknown }): MetricRow[] => {
  const rows = mustHaveRows(result);
  const missing = missingMetrics(rows);
  if (missing.length > 0) throw new Error(`The data quality report came back incomplete: ${missing.join(", ")}`);
  return rows;
};

export async function fetchDataQuality(): Promise<DataQuality> {
  const [funnel, years, makes, currencies, metrics, freshness, alerts] = await Promise.all([
    supabase.from("data_quality_funnel").select("stage, n, priced_flag_disagrees, reason_disagrees"),
    supabase.from("data_quality_by_year").select("sale_year, results, sold, priced, indexed"),
    supabase.from("data_quality_by_make").select("make, results, sold, priced, rule_matched, first_year, last_year"),
    supabase.from("data_quality_currencies").select("currency, n").order("n", { ascending: false }),
    supabase.from("data_quality_metrics").select("key, value"),
    supabase.rpc("data_freshness"),
    supabase
      .from("ingest_alerts")
      .select("id, job, opened_at, resolved_at, last_output_at, dispatches, last_dispatch_status")
      .order("opened_at", { ascending: false })
      .limit(5),
  ]);
  const alertRows = alerts.error ? null : alerts.data;
  const alertsKnown = areIngestAlerts(alertRows);
  if (!alertsKnown) reportError("data-quality.alerts", alerts.error ?? "unreadable answer");
  return {
    funnel: toFunnel(mustHaveRows(funnel, ["n", "priced_flag_disagrees", "reason_disagrees"]) as FunnelRow[]),
    years: toYearCoverage(mustHaveRows(years, ["sale_year", "results"]) as YearRow[]),
    makes: toMakeCoverage(mustHaveRows(makes, ["results"]) as MakeRow[]),
    currencies: ((must(currencies) ?? []) as { currency: string | null; n: number }[]).map((c) => ({
      currency: c.currency ?? "Unknown",
      n: Number(c.n),
    })),
    metrics: toMetrics(mustHaveMetrics(metrics as { data: MetricRow[] | null; error: unknown })),
    freshness: toFreshness((must(freshness) ?? []) as FreshnessRow[]),
    alerts: alertsKnown ? toIngestAlerts(alertRows) : null,
  };
}

export const useDataQuality = () =>
  useQuery({ queryKey: queryKeys.dataQuality(), queryFn: fetchDataQuality, staleTime: 5 * 60_000 });

export const useDataAsOf = () =>
  useQuery({
    queryKey: queryKeys.dataFreshness(),
    queryFn: async (): Promise<DataAsOf | null> =>
      toDataAsOf(toFreshness((must(await supabase.rpc("data_freshness")) ?? []) as FreshnessRow[])),
    staleTime: 5 * 60_000,
  });

export const useCoverageTotals = () =>
  useQuery({
    queryKey: queryKeys.dataCoverage(),
    queryFn: async (): Promise<CoverageTotals> =>
      toCoverageTotals(
        toYearCoverage(
          mustHaveRows(await supabase.from("data_quality_by_year").select("sale_year, results, sold, priced, indexed"), [
            "sale_year",
            "results",
          ]) as YearRow[],
        ),
      ),
    staleTime: 5 * 60_000,
  });
