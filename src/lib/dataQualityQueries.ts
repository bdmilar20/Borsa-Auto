import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import { reportError } from "@/lib/reportError";
import {
  areIngestAlerts,
  isCount,
  nullableCount,
  nullableTimestamp,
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

const mustHaveRows = <T,>(
  { data, error }: { data: T[] | null; error: unknown },
  valid: (row: T) => boolean,
  allowEmpty = false,
): T[] => {
  if (error) throw error;
  const rows = data ?? [];
  if (!allowEmpty && !rows.length) throw new Error("The data quality report came back empty");
  if (!Array.isArray(rows) || !rows.every((row) => row && valid(row))) {
    throw new Error("The data quality report came back incomplete");
  }
  return rows;
};

const mustHaveMetrics = (result: { data: MetricRow[] | null; error: unknown }): MetricRow[] => {
  const rows = mustHaveRows(result, (row) => typeof row.key === "string" && row.value !== undefined);
  if (new Set(rows.map((row) => row.key)).size < rows.length) throw new Error("The data quality report repeats a figure");
  const missing = missingMetrics(rows);
  if (missing.length > 0) throw new Error(`The data quality report came back incomplete: ${missing.join(", ")}`);
  return rows;
};

const readYears = () => supabase.from("data_quality_by_year").select("sale_year, results, sold, priced, indexed");

const coverage = (result: Awaited<ReturnType<typeof readYears>>) =>
  toYearCoverage(mustHaveRows(result, (row) =>
    isCount(row.sale_year) && isCount(row.results) && [row.sold, row.priced, row.indexed].every(nullableCount),
  ) as YearRow[]);

const readFreshness = (result: { data: FreshnessRow[] | null; error: unknown }) =>
  toFreshness(mustHaveRows(result, (row) =>
    typeof row.source === "string" && typeof row.expected_every === "string" && nullableTimestamp(row.last_at),
  true));

export async function fetchDataQuality(): Promise<DataQuality> {
  const [funnel, years, makes, currencies, metrics, freshness, alerts] = await Promise.all([
    supabase.from("data_quality_funnel").select("stage, n, priced_flag_disagrees, reason_disagrees"),
    readYears(),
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
    funnel: toFunnel(mustHaveRows(funnel, (row) =>
      typeof row.stage === "string" && [row.n, row.priced_flag_disagrees, row.reason_disagrees].every(isCount),
    ) as FunnelRow[]),
    years: coverage(years),
    makes: toMakeCoverage(mustHaveRows(makes, (row) =>
      typeof row.make === "string" && isCount(row.results) &&
      [row.sold, row.priced, row.rule_matched, row.first_year, row.last_year].every(nullableCount),
    ) as MakeRow[]),
    currencies: mustHaveRows(currencies, (row) =>
      (row.currency === null || typeof row.currency === "string") && isCount(row.n),
    true).map((c) => ({
      currency: c.currency ?? "Unknown",
      n: Number(c.n),
    })),
    metrics: toMetrics(mustHaveMetrics(metrics as { data: MetricRow[] | null; error: unknown })),
    freshness: readFreshness(freshness),
    alerts: alertsKnown ? toIngestAlerts(alertRows) : null,
  };
}

export const useDataQuality = () =>
  useQuery({ queryKey: queryKeys.dataQuality(), queryFn: fetchDataQuality, staleTime: 5 * 60_000 });

export const useDataAsOf = () =>
  useQuery({
    queryKey: queryKeys.dataFreshness(),
    queryFn: async (): Promise<DataAsOf | null> =>
      toDataAsOf(readFreshness(await supabase.rpc("data_freshness"))),
    staleTime: 5 * 60_000,
  });

export const useCoverageTotals = () =>
  useQuery({
    queryKey: queryKeys.dataCoverage(),
    queryFn: async (): Promise<CoverageTotals> => toCoverageTotals(coverage(await readYears())),
    staleTime: 5 * 60_000,
  });
