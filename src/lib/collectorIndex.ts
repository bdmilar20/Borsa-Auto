/**
 * The Borsa Collector Car Index, as read from the `collector_car_index` view:
 * the `Market` rows of `collector_index_segments`
 * (supabase/migrations/20261209150000_index_segments.sql).
 *
 * All of the index arithmetic happens in Postgres; this module only maps rows
 * into the series the dashboard draws. The method is described at /methodology
 * and in the migration header. Keep `INDEX_PARAMS` in step with the `params`
 * CTE there: it exists so the methodology page quotes the real numbers.
 */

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
  /** `numeric` arrives as a string; null where the view has no level. */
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
  /** Levels, oldest first: the input to `changeOver` / `windowOf`. */
  levels: number[];
  latest: CollectorIndexPoint;
}

const monthLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** "Jan 2020": the month the index equals `baseLevel`. */
export const BASE_LABEL = monthLabel(INDEX_PARAMS.baseMonth);

/** Null when the view is empty, so callers show a message instead of a flat line. */
export function toCollectorIndex(rows: CollectorIndexRow[]): CollectorIndex | null {
  const points = carryLevelsForward(
    [...rows]
      .sort((a, b) => a.month_start.localeCompare(b.month_start))
      .map((r) => ({
        month: r.month_start,
        label: monthLabel(r.month_start),
        // A missing level carries the previous month forward, never 0 (see indexLevels.ts).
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
