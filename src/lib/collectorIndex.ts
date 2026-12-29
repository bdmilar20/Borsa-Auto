import { formatMonthOf } from "@/lib/timeAxis";
import { carryLevelsForward, parseLevel } from "@/lib/indexLevels";

export const INDEX_NAME = "Borsa Collector Car Index";

export const INDEX_PARAMS = {
  baseMonth: "2020-01-01",
  baseLevel: 100,
  windowMonths: 3,
  minWindowSales: 5,
  minConstituents: 10,
  minRelative: 0.5,
  maxRelative: 2,
  weightMonths: 12,
} as const;

export interface CollectorIndexRow {
  month_start: string;
  level: number | string | null;
  constituents: number;
  window_sales: number;
  max_weight_share: number | string | null;
  published: boolean;
  provisional: boolean;
}

export interface CollectorIndexPoint {
  month: string;
  label: string;
  level: number;
  constituents: number;
  windowSales: number;
  published: boolean;
  provisional: boolean;
}

export interface CollectorIndex {
  points: CollectorIndexPoint[];
  levels: number[];
  latest: CollectorIndexPoint;
}

export const BASE_LABEL = formatMonthOf(INDEX_PARAMS.baseMonth);

export function toCollectorIndex(rows: CollectorIndexRow[]): CollectorIndex | null {
  const points = carryLevelsForward(
    [...rows]
      .sort((a, b) => a.month_start.localeCompare(b.month_start))
      .map((r) => ({
        month: r.month_start,
        label: formatMonthOf(r.month_start),
        level: parseLevel(r.level),
        constituents: r.constituents,
        windowSales: r.window_sales,
        published: r.published,
        provisional: r.provisional,
      })),
  );
  if (points.length === 0) return null;
  return { points, levels: points.map((p) => p.level), latest: points[points.length - 1] };
}
