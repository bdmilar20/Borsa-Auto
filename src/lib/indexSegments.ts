
import { INDEX_PARAMS } from "@/lib/collectorIndex";
import { carryLevelsForward, parseLevel } from "@/lib/indexLevels";

export type SegmentKind = "market" | "country" | "tier";

export interface SegmentMeta {
  key: string;
  name: string;
  kind: SegmentKind;
  basis: string;
}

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

export interface SegmentIndexRow {
  segment: string;
  month_start: string;
  level: number | string | null;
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
  levels: number[];
  latest: SegmentPoint;
  unpublishedMonths: number;
}

export function toSegmentIndexes(rows: SegmentIndexRow[]): SegmentIndex[] {
  const bySegment = new Map<string, (Omit<SegmentPoint, "level"> & { level: number | null })[]>();
  for (const r of rows) {
    const point = {
      month: r.month_start,
      level: parseLevel(r.level),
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
    const raw = bySegment.get(meta.key);
    if (!raw) continue;
    const points: SegmentPoint[] = carryLevelsForward(raw.sort((a, b) => a.month.localeCompare(b.month)));
    if (points.length < 2) continue;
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

export const SEGMENT_METHOD_NOTE =
  `${INDEX_PARAMS.baseLevel} = January 2020 · chained from rolling ` +
  `${INDEX_PARAMS.windowMonths}-month median prices, weighted by sales`;
