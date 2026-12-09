import type { ReactNode } from "react";
import type { RangeKey } from "@/lib/marketMetrics";

export interface ChartPoint {
  /** ISO date, the first of the month: `yyyy-mm-dd`. */
  t: string;
  v: number;
}

export interface ChartSeries {
  id: string;
  name: string;
  points: ChartPoint[];
}

export interface ValueFormat {
  /** Compact, for the y axis. */
  axis: (v: number) => string;
  /** Full, for the readout and the value pill. */
  value: (v: number) => string;
}

/** What the header shows, and what a page's `header` render-prop receives. */
export interface ChartReadout {
  /** Hovered or last value (end of the measured span). Null for multi-series. */
  value: number | null;
  /** Percent change from the window's first point. Null for multi-series. */
  change: number | null;
  /** Hovered date, measured span ("Mar ’22 → Jan ’24"), or the range phrase. */
  date: string;
  /** Epoch ms of the hovered point; null when not hovering or measuring. */
  t: number | null;
  isHover: boolean;
  isMeasuring: boolean;
  range: RangeKey;
  zoomed: boolean;
}

export type ChartHeader = (readout: ChartReadout) => ReactNode;
