import type { ReactNode } from "react";
import type { RangeKey } from "@/lib/marketMetrics";

export interface ChartPoint {
  t: string;
  v: number;
  n?: number;
}

export interface VolumePoint {
  t: string;
  v: number;
}

export interface ChartMarker {
  t: string;
  v: number;
  label?: string;
  href?: string;
  variant?: "sold" | "bid";
}

export interface ChartSeries {
  id: string;
  name: string;
  points: ChartPoint[];
}

export interface ValueFormat {
  axis: (v: number) => string;
  axisAt?: (v: number, step: number) => string;
  value: (v: number) => string;
}

export interface ChartReadout {
  value: number | null;
  change: number | null;
  date: string;
  t: number | null;
  isHover: boolean;
  isMeasuring: boolean;
  volume: number | null;
  marker: ChartMarker | null;
  range: RangeKey;
}

export type ChartHeader = (readout: ChartReadout) => ReactNode;
