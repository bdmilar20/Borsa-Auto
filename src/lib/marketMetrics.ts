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

export type RangeKey = "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "5Y" | "All";

export interface RangeOption {
  key: RangeKey;
  /**
   * Months of movement the window covers. `YTD` varies with the date and `All`
   * is unbounded, so read it through `monthsIn` rather than from here.
   */
  months: number;
  /** Spelled out for prose and aria labels — "1Y" is fine in a chip, not in a sentence. */
  label: string;
}

/** `All` asks `windowOf` for everything: no history is longer than this. */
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

/**
 * The windows the stock chart offers. 3Y stays a valid key but is not a button.
 *
 * 1M is deliberately absent. Every series in this app is monthly — a rolling
 * three-month median observed once a month — so a one-month window holds two
 * points and draws a single straight segment between them. There is no
 * intramonth movement to show, and a two-point "chart" reads as a broken one.
 * 3M is the shortest honest window; `ChartBody` draws point markers once a
 * window is this sparse so the four observations read as data.
 */
export const CHART_RANGES: RangeKey[] = ["3M", "6M", "YTD", "1Y", "5Y", "All"];

/** At or below this many visible points, a line alone misreads: mark each observation. */
export const SPARSE_POINTS = 8;

export const isRangeKey = (value: unknown): value is RangeKey =>
  typeof value === "string" && RANGES.some((r) => r.key === value);

/**
 * Months of change a window covers.
 *
 * `YTD` is the months elapsed since January of `now`'s year, so in March it is
 * 2 and `windowOf` returns January, February and March. Pass the latest data
 * point's date as `now` when the data lags the calendar. `now` is injectable so
 * tests do not depend on the day they run.
 */
export const monthsIn = (key: RangeKey, now: Date = new Date()): number => {
  if (key === "YTD") return now.getUTCMonth();
  if (key === "All") return ALL_MONTHS;
  return RANGES.find((r) => r.key === key)?.months ?? 12;
};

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
export const windowOf = <T>(history: T[], months: number): T[] => {
  if (history.length === 0) return [];
  return history.slice(Math.max(0, history.length - (months + 1)));
};

/** Percent change from `from` to `to`. Zero when there is no baseline to measure from. */
export const changeBetween = (from: number, to: number): number =>
  !from ? 0 : ((to - from) / from) * 100;

/** Percent change across `months`, measured from the first point of that window. */
export const changeOver = (history: number[], months: number): number => {
  const w = windowOf(history, months);
  if (w.length < 2) return 0;
  return changeBetween(w[0], w[w.length - 1]);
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

/** A count with thousands separators: `12,345`. */
export const formatCount = (value: number): string => value.toLocaleString("en-US");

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
