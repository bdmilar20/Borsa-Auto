/**
 * The Borsa index family, as read from the `collector_index_segments`
 * materialized view (supabase/migrations/20261209150000_index_segments.sql).
 *
 * Every segment is the same computation over the same sales base — a chained,
 * sales-weighted geometric mean of per-model rolling three-month median price
 * relatives — differing only in which models are members. The headline index is
 * the `Market` segment; `collectorIndex.ts` reads it through the
 * `collector_car_index` view, which is a window onto this same data.
 *
 * All the arithmetic happens in Postgres. This module only groups rows into
 * series and carries the copy that explains each segment.
 */

import { INDEX_PARAMS } from "@/lib/collectorIndex";

/** The constituent floor for a segment month. Lower than the headline's by design. */
export const SEGMENT_MIN_CONSTITUENTS = 6;

export type SegmentKind = "market" | "country" | "tier";

export interface SegmentMeta {
  /** The `segment` value in the view. */
  key: string;
  /** How it is labelled in the UI. */
  name: string;
  kind: SegmentKind;
  /** One line explaining membership, shown under the chart. */
  basis: string;
}

/**
 * Display order: the whole market, then price tiers from the top down, then
 * countries. Tiers come first because "is the expensive end leading?" is the
 * question the data answers most clearly.
 *
 * Membership rules live in `index_segment_members`; the `basis` strings restate
 * them, so change both together.
 *
 * Only segments that publish a level nearly every month are listed. A $1M+ tier
 * was measured and left out: 22 models and 123 sales in twelve years clear it,
 * and even a $250k floor publishes 19 of 83 months.
 */
export const SEGMENTS: SegmentMeta[] = [
  {
    key: "Market",
    name: "Borsa Collector Car Index",
    kind: "market",
    basis: "Every model that clears the sales threshold.",
  },
  {
    key: "Blue Chip",
    name: "Blue Chip Index",
    kind: "tier",
    basis: "Models whose all-time median sale is $100,000 or more.",
  },
  {
    key: "Core",
    name: "Core Market Index",
    kind: "tier",
    basis: "Models whose all-time median sale is $25,000 to $100,000.",
  },
  {
    key: "Attainable",
    name: "Attainable Index",
    kind: "tier",
    basis: "Models whose all-time median sale is under $25,000.",
  },
  { key: "German", name: "German Index", kind: "country", basis: "Models from German makes." },
  { key: "Italian", name: "Italian Index", kind: "country", basis: "Models from Italian makes." },
  { key: "British", name: "British Index", kind: "country", basis: "Models from British makes." },
  { key: "Japanese", name: "Japanese Index", kind: "country", basis: "Models from Japanese makes." },
  { key: "American", name: "American Index", kind: "country", basis: "Models from American makes." },
];

const BY_KEY = new Map(SEGMENTS.map((s) => [s.key, s]));

export const segmentMeta = (key: string): SegmentMeta | undefined => BY_KEY.get(key);

export interface SegmentIndexRow {
  segment: string;
  month_start: string;
  level: number | string;
  constituents: number;
  window_sales: number;
  published: boolean;
  provisional: boolean;
}

export interface SegmentPoint {
  month: string;
  level: number;
  constituents: number;
  windowSales: number;
  published: boolean;
  provisional: boolean;
}

export interface SegmentIndex extends SegmentMeta {
  points: SegmentPoint[];
  /** Levels, oldest first: the input to `changeOver` / `windowOf`. */
  levels: number[];
  latest: SegmentPoint;
  /** Months whose level carried forward because too few models qualified. */
  unpublishedMonths: number;
}

/**
 * Group rows into one series per segment, in `SEGMENTS` order. Segments the view
 * does not contain are skipped rather than drawn flat, and a segment with fewer
 * than two months is dropped: there is no change to show.
 */
export function toSegmentIndexes(rows: SegmentIndexRow[]): SegmentIndex[] {
  const bySegment = new Map<string, SegmentPoint[]>();
  for (const r of rows) {
    const level = Number(r.level);
    if (!Number.isFinite(level)) continue;
    const point: SegmentPoint = {
      month: r.month_start,
      level,
      constituents: r.constituents,
      windowSales: r.window_sales,
      published: r.published,
      provisional: r.provisional,
    };
    const list = bySegment.get(r.segment);
    if (list) list.push(point);
    else bySegment.set(r.segment, [point]);
  }

  const out: SegmentIndex[] = [];
  for (const meta of SEGMENTS) {
    const points = bySegment.get(meta.key);
    if (!points || points.length < 2) continue;
    points.sort((a, b) => a.month.localeCompare(b.month));
    out.push({
      ...meta,
      points,
      levels: points.map((p) => p.level),
      latest: points[points.length - 1],
      unpublishedMonths: points.filter((p) => !p.published).length,
    });
  }
  return out;
}

/** "100 = Jan 2020 · rolling 3-month median prices" — the footnote every segment shares. */
export const SEGMENT_METHOD_NOTE =
  `${INDEX_PARAMS.baseLevel} = January 2020 · chained from rolling ` +
  `${INDEX_PARAMS.windowMonths}-month median prices, weighted by sales`;
