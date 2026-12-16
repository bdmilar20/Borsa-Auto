
export type RangeKey = "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "5Y" | "All";

export interface RangeOption {
  key: RangeKey;
  months: number;
  label: string;
}

export const ALL_MONTHS = Number.MAX_SAFE_INTEGER;

export const RANGES: RangeOption[] = [
  { key: "1M", months: 1, label: "1 month" },
  { key: "3M", months: 3, label: "3 months" },
  { key: "6M", months: 6, label: "6 months" },
  { key: "YTD", months: 12, label: "year to date" },
  { key: "1Y", months: 12, label: "1 year" },
  { key: "3Y", months: 36, label: "3 years" },
  { key: "5Y", months: 60, label: "5 years" },
  { key: "All", months: ALL_MONTHS, label: "all time" },
];

export const CHART_RANGES: RangeKey[] = ["3M", "6M", "YTD", "1Y", "5Y", "All"];

export const SPARSE_POINTS = 8;

export const isRangeKey = (value: unknown): value is RangeKey =>
  typeof value === "string" && RANGES.some((r) => r.key === value);

export const monthsIn = (key: RangeKey, now: Date = new Date()): number => {
  if (key === "YTD") return now.getUTCMonth();
  if (key === "All") return ALL_MONTHS;
  return RANGES.find((r) => r.key === key)?.months ?? 12;
};

export const rangeLabel = (key: RangeKey): string =>
  RANGES.find((r) => r.key === key)?.label ?? key;

export const windowOf = <T>(history: T[], months: number): T[] => {
  if (history.length === 0) return [];
  return history.slice(Math.max(0, history.length - (months + 1)));
};

export const changeBetween = (from: number, to: number): number =>
  !from ? 0 : ((to - from) / from) * 100;

export const changeOver = (history: number[], months: number): number => {
  const w = windowOf(history, months);
  if (w.length < 2) return 0;
  return changeBetween(w[0], w[w.length - 1]);
};

export const toPercentChange = (series: number[]): number[] => {
  const base = series[0];
  if (!base) return series.map(() => 0);
  return series.map((v) => ((v - base) / base) * 100);
};

export const sharedDomain = (seriesList: number[][]): [number, number] => {
  const points = seriesList.flat();
  if (points.length === 0) return [0, 1];
  const min = Math.min(...points);
  const max = Math.max(...points);
  return min === max ? [min - 1, max + 1] : [min, max];
};


export const formatCount = (value: number): string => value.toLocaleString("en-US");

export const formatUsd = (value: number): string =>
  `$${Math.round(value).toLocaleString("en-US")}`;

export const formatUsdCompact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
};

export const formatPct = (value: number): string =>
  `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}%`;
