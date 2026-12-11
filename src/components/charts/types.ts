import type { ReactNode } from "react";
import type { RangeKey } from "@/lib/marketMetrics";

export interface ChartPoint {
  /** ISO date, the first of the month: `yyyy-mm-dd`. */
  t: string;
  v: number;
  /**
   * Sales behind this point, where the series is a rolling median. When set,
   * the chart's summary quotes a change only if both ends of the window rest on
   * `MIN_ENDPOINT_SALES`, the rule every model change on the site follows.
   */
  n?: number;
}

/** A monthly count (sales) drawn as thin bars along the bottom of the plot. */
export interface VolumePoint {
  /** ISO date; any day in the month matches that month's bar. */
  t: string;
  v: number;
}

/** One individual sale, drawn as a hollow dot behind the line. */
export interface ChartMarker {
  /** ISO date of the sale. */
  t: string;
  v: number;
  label?: string;
  /** Carried into the readout; markers themselves are never click targets. */
  href?: string;
  /** `sold` is a hollow circle, `bid` (a reserve not met) a hollow diamond. */
  variant?: "sold" | "bid";
}

export interface ChartSeries {
  id: string;
  name: string;
  points: ChartPoint[];
}

export interface ValueFormat {
  /** Compact, for the y axis. */
  axis: (v: number) => string;
  /**
   * Axis label given the tick step, so a zoomed span prints enough decimals
   * for neighbouring ticks to stay distinct. Preferred over `axis` when set.
   */
  axisAt?: (v: number, step: number) => string;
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
  /** Count for the hovered (or latest) month when `volume` is supplied. */
  volume: number | null;
  /** The sale nearest the pointer, when hovering close to one. */
  marker: ChartMarker | null;
  range: RangeKey;
}

export type ChartHeader = (readout: ChartReadout) => ReactNode;
