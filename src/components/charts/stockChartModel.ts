import {
  ALL_MONTHS,
  RangeKey,
  changeBetween,
  changeOver,
  formatPct,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";
import { formatMonthLong, formatMonthYear, timeTicks } from "@/lib/timeAxis";
import { MIN_ENDPOINT_SALES } from "@/lib/marketModel";
import type { PlotRect } from "./ChartBody";
import { VOLUME_SHARE } from "./layout";
import { niceTicks } from "./niceTicks";
import type { ChartMarker, ChartReadout, ChartSeries, ValueFormat } from "./types";

const MARKER_PAD = 0.7;
const DAY_MS = 86_400_000;

export interface Dot extends ChartMarker {
  ms: number;
}

export interface Prepared {
  ms: number;
  v: number;
  n?: number;
}

const thinEnd = (p: Prepared | undefined): boolean => p?.n !== undefined && p.n < MIN_ENDPOINT_SALES;

export const nearestIndex = (times: number[], t: number): number => {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(times[lo - 1] - t) <= Math.abs(times[lo] - t)) return lo - 1;
  return lo;
};

export interface ViewInput {
  allTimes: number[];
  months: number;
  prepared: Prepared[][];
  inputs: ChartSeries[];
  percent: boolean;
  isMulti: boolean;
  markerRows: Dot[];
  compact: boolean;
  hasVolume: boolean;
}

export function buildView({
  allTimes,
  months,
  prepared,
  inputs,
  percent,
  isMulti,
  markerRows,
  compact,
  hasVolume,
}: ViewInput) {
  if (allTimes.length === 0) return null;
  const windowed = windowOf(allTimes, months);
  const from = windowed[0];
  const to = allTimes[allTimes.length - 1];
  const times = allTimes.filter((t) => t >= from && t <= to);
  if (times.length < 2) return null;

  const rows = prepared.map((s) => {
    const vis = s.filter((p) => p.ms >= from && p.ms <= to);
    const plotted = percent ? toPercentChange(vis.map((p) => p.v)) : vis.map((p) => p.v);
    return {
      vis,
      plotted,
      byMs: new Map(vis.map((p, i) => [p.ms, plotted[i]])),
    };
  });

  const data = times.map((t) => {
    const row: Record<string, number | undefined> = { t };
    inputs.forEach((s, i) => {
      row[s.id] = rows[i].byMs.get(t);
    });
    return row;
  });

  const all = rows.flatMap((r) => r.plotted);
  let lo = percent ? Math.min(0, ...all) : Math.min(...all);
  let hi = percent ? Math.max(0, ...all) : Math.max(...all);

  const dots: Dot[] = [];
  if (!isMulti) {
    const span = hi - lo || Math.abs(hi) * 0.1 || 1;
    const floor = lo - span * MARKER_PAD - (hasVolume ? span * VOLUME_SHARE * 1.5 : 0);
    const ceil = hi + span * MARKER_PAD;
    const monthEnd = to + 31 * DAY_MS;
    for (const m of markerRows) {
      if (m.ms < from || m.ms >= monthEnd) continue;
      if (m.v < floor || m.v > ceil) continue;
      dots.push({ ...m, ms: Math.min(m.ms, to) });
    }
    if (dots.length > 0) {
      lo = floor;
      hi = ceil;
    } else if (hasVolume) {
      lo -= span * VOLUME_SHARE * 1.5;
    }
  }
  const yTicks = niceTicks(lo, hi, compact ? 4 : 5);

  const first = rows[0].vis[0]?.v;
  const last = rows[0].vis[rows[0].vis.length - 1]?.v;
  const up = isMulti || first == null || last == null ? true : last >= first;

  const { ticks: xTicks, step: xStep } = timeTicks(
    times[0],
    times[times.length - 1],
    compact ? { minTicks: 3, maxTicks: 5 } : undefined,
  );
  return {
    dots,
    times,
    rows,
    data,
    yTicks,
    yDomain: [yTicks[0], yTicks[yTicks.length - 1]] as [number, number],
    xTicks,
    xStep,
    xDomain: [times[0], times[times.length - 1]] as [number, number],
    up,
  };
}

export type ChartView = NonNullable<ReturnType<typeof buildView>>;

export interface ReadoutState {
  range: RangeKey;
  hover: number | null;
  anchor: number | null;
  measuring: boolean;
  isMulti: boolean;
  markerHover: number | null;
  volumeAt: (t: number) => number | null;
}

export function readoutFor(view: ChartView | null, s: ReadoutState): ChartReadout {
  const { range, hover, anchor, measuring, isMulti, markerHover, volumeAt } = s;
  const base = { range };
  if (!view)
    return {
      ...base,
      value: null,
      change: null,
      date: rangeLabel(range),
      t: null,
      isHover: false,
      isMeasuring: false,
      volume: null,
      marker: null,
    };

  const main = view.rows[0];
  const single = !isMulti;

  if (measuring && anchor != null && hover != null) {
    const [a, b] = anchor <= hover ? [anchor, hover] : [hover, anchor];
    const va = main.byMs.get(view.times[a]);
    const vb = main.byMs.get(view.times[b]);
    return {
      ...base,
      value: single ? (vb ?? null) : null,
      change: single && va != null && vb != null ? changeBetween(va, vb) : null,
      date: `${formatMonthYear(view.times[a])} → ${formatMonthYear(view.times[b])}`,
      t: view.times[b],
      isHover: true,
      isMeasuring: true,
      volume: null,
      marker: null,
    };
  }
  if (hover != null && view.times[hover] != null) {
    const t = view.times[hover];
    const v = main.byMs.get(t);
    const first = main.vis[0]?.v;
    return {
      ...base,
      value: single ? (v ?? null) : null,
      change: single && v != null && first != null ? changeBetween(first, v) : null,
      date: formatMonthLong(t),
      t,
      isHover: true,
      isMeasuring: false,
      volume: volumeAt(t),
      marker: markerHover != null ? (view.dots[markerHover] ?? null) : null,
    };
  }
  const vals = main.vis.map((p) => p.v);
  return {
    ...base,
    value: single ? (vals[vals.length - 1] ?? null) : null,
    change: single ? changeOver(vals, ALL_MONTHS) : null,
    date: `over ${rangeLabel(range)}`,
    t: null,
    isHover: false,
    isMeasuring: false,
    volume: volumeAt(view.times[view.times.length - 1]),
    marker: null,
  };
}

export function describeView(
  view: ChartView | null,
  { isMulti, inputs, percent, format }: { isMulti: boolean; inputs: ChartSeries[]; percent: boolean; format: ValueFormat },
): string {
  if (!view) return "";
  const span = `${formatMonthYear(view.times[0])} to ${formatMonthYear(view.times[view.times.length - 1])}`;
  const parts = view.rows.map((row, i) => {
    const vals = row.plotted;
    if (vals.length === 0) return "";
    const first = vals[0];
    const last = vals[vals.length - 1];
    const name = isMulti ? `${inputs[i]?.name ?? "Series"}: ` : "";
    const quotable = !thinEnd(row.vis[0]) && !thinEnd(row.vis[row.vis.length - 1]);
    if (percent) return `${name}${quotable ? format.value(last) : "not enough sales to quote"}`;
    let hiAt = 0;
    let loAt = 0;
    vals.forEach((v, j) => {
      if (v > vals[hiAt]) hiAt = j;
      if (v < vals[loAt]) loAt = j;
    });
    return (
      `${name}${format.value(first)} to ${format.value(last)} ` +
      `(${quotable ? formatPct(changeBetween(first, last)) : "not enough sales to quote a change"}); ` +
      `high ${format.value(vals[hiAt])} in ${formatMonthYear(row.vis[hiAt].ms)}, ` +
      `low ${format.value(vals[loAt])} in ${formatMonthYear(row.vis[loAt].ms)}`
    );
  });
  return `Monthly, ${span}. ${parts.filter(Boolean).join(". ")}.`;
}

export interface VolumeBar {
  t: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function volumeBarsFor(view: ChartView, plot: PlotRect, volumeByMonth: Map<number, number>): VolumeBar[] {
  const [d0, d1] = view.xDomain;
  const inView = view.times.filter((t) => volumeByMonth.has(t));
  const max = Math.max(1, ...inView.map((t) => volumeByMonth.get(t) ?? 0));
  const maxH = plot.height * VOLUME_SHARE;
  const w = Math.max(1, Math.min(14, (plot.width / Math.max(1, view.times.length)) * 0.55));
  return inView.flatMap((t) => {
    const v = volumeByMonth.get(t) ?? 0;
    if (v <= 0) return [];
    const h = Math.max(1, (v / max) * maxH);
    const cx = plot.x + ((t - d0) / (d1 - d0)) * plot.width;
    const x = Math.min(Math.max(cx - w / 2, plot.x), plot.x + plot.width - w);
    return [{ t, x, y: plot.y + plot.height - h, w, h }];
  });
}
