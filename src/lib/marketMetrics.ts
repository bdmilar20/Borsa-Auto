/**
 * One definition of a time window, shared by every panel that shows a change.
 *
 * Before this existed each panel picked its own window and hardcoded it: the
 * movers showed 6mo, the screener showed 3/6/12 side by side, the heat map had
 * a private toggle, and the change figures on `Car` were literals that had no
 * relationship to `priceHistory` at all. Nothing on the page agreed with
 * anything else. Everything now derives from the same history array and the
 * same selected window.
 */

export type RangeKey = "3M" | "6M" | "1Y" | "3Y" | "5Y";

export interface RangeOption {
  key: RangeKey;
  months: number;
  /** Spelled out for prose and aria labels — "1Y" is fine in a chip, not in a sentence. */
  label: string;
}

export const RANGES: RangeOption[] = [
  { key: "3M", months: 3, label: "3 months" },
  { key: "6M", months: 6, label: "6 months" },
  { key: "1Y", months: 12, label: "1 year" },
  { key: "3Y", months: 36, label: "3 years" },
  { key: "5Y", months: 60, label: "5 years" },
];

export const monthsIn = (key: RangeKey): number =>
  RANGES.find((r) => r.key === key)?.months ?? 12;

export const rangeLabel = (key: RangeKey): string =>
  RANGES.find((r) => r.key === key)?.label ?? key;

/**
 * The slice of history covering `months` of movement.
 *
 * Note the `+ 1`: measuring three months of change needs four monthly points —
 * the baseline plus three steps. Returning only `months` points would silently
 * report a window one step short, which is the kind of off-by-one nobody
 * notices until two numbers on the same screen disagree.
 */
export const windowOf = (history: number[], months: number): number[] => {
  if (history.length === 0) return [];
  return history.slice(Math.max(0, history.length - (months + 1)));
};

/** Percent change across `months`, measured from the first point of that window. */
export const changeOver = (history: number[], months: number): number => {
  const w = windowOf(history, months);
  const base = w[0];
  if (!base || w.length < 2) return 0;
  return ((w[w.length - 1] - base) / base) * 100;
};

/**
 * Rebase a series to percent change from its own first point.
 *
 * Required before several series can share a y-axis: a $22k car and a $118k car
 * are not comparable in dollars, but they are in percent.
 */
export const toPercentChange = (series: number[]): number[] => {
  const base = series[0];
  if (!base) return series.map(() => 0);
  return series.map((v) => ((v - base) / base) * 100);
};

/** Symmetric bounds covering every series, so charts drawn together are readable together. */
export const sharedDomain = (seriesList: number[][]): [number, number] => {
  const points = seriesList.flat();
  if (points.length === 0) return [0, 1];
  const min = Math.min(...points);
  const max = Math.max(...points);
  return min === max ? [min - 1, max + 1] : [min, max];
};

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export const formatUsd = (value: number): string =>
  `$${Math.round(value).toLocaleString("en-US")}`;

/** Axis and chip figures, where the full number would crowd out everything else. */
export const formatUsdCompact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
};

export const formatPct = (value: number): string =>
  `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}%`;
