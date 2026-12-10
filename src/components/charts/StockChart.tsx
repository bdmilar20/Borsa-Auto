import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import RangeChips from "@/components/shared/RangeChips";
import { RankedSeriesTooltip } from "@/components/shared/ChartTooltip";
import { seriesStyle } from "@/lib/seriesPalette";
import {
  ALL_MONTHS,
  CHART_RANGES,
  SPARSE_POINTS,
  RangeKey,
  changeBetween,
  changeOver,
  formatPct,
  monthsIn,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";
import { formatMonthLong, formatMonthYear, isoToMs, msToIsoMonth, timeTicks } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";
import ChartBody, { PlotRect, SeriesDef } from "./ChartBody";
import { VOLUME_SHARE, layoutFor } from "./layout";
import { niceTicks, tickStep } from "./niceTicks";
import { PERCENT_FORMAT, USD_FORMAT } from "./adapters";
import type {
  ChartHeader,
  ChartMarker,
  ChartPoint,
  ChartReadout,
  ChartSeries,
  ValueFormat,
  VolumePoint,
} from "./types";

export const EMPTY_MESSAGE = "Needs two months of sales to draw a chart";

const UP = "hsl(var(--up))";
const DOWN = "hsl(var(--down))";
const HAIRLINE = "hsl(var(--muted-foreground) / 0.5)";
/** Pointer travel, in px, before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Pointer distance, in px, within which a sale marker is "hovered". */
const MARKER_REACH = 12;
/** Headroom for sale dots above and below the line, as a share of the line's own span. */
const MARKER_PAD = 0.7;
const DAY_MS = 86_400_000;
const NEUTRAL = "hsl(var(--foreground))";

interface StockChartBase {
  /** Value formats; defaults to compact USD on the axis. */
  format?: ValueFormat;
  /** Tailwind height classes (responsive ok) or a pixel number. */
  height?: string | number;
  range?: RangeKey;
  onRangeChange?: (next: RangeKey) => void;
  defaultRange?: RangeKey;
  /** Replaces the default readout header. */
  header?: ChartHeader;
  /** Which windows get a button. */
  rangeOptions?: RangeKey[];
  /** Accessible name of the chart. */
  label?: string;
  className?: string;
  /** Single series only: monthly counts as thin neutral bars along the bottom ~18% of the plot. */
  volume?: VolumePoint[];
  /** Noun for the volume count in the readout. */
  volumeLabel?: string;
  /** Single series only: individual sales as hollow neutral dots behind the line. */
  markers?: ChartMarker[];
  /** Small embedded chart: no range buttons or hints, slimmer axes, fewer ticks. */
  compact?: boolean;
}

export type StockChartProps = StockChartBase &
  (
    | { points: ChartPoint[]; series?: undefined; mode?: undefined }
    | { series: ChartSeries[]; points?: undefined; mode?: "price" | "percent" }
  );

interface Dot extends ChartMarker {
  ms: number;
}

interface Prepared {
  ms: number;
  v: number;
}

const formatSaleDate = (iso: string): string =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

const nearestIndex = (times: number[], t: number): number => {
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

/** A sale: hollow circle (sold) or hollow diamond (bid to), neutral, never a click target. */
const DotMark = ({
  cx,
  cy,
  variant,
  active,
}: {
  cx: number;
  cy: number;
  variant?: "sold" | "bid";
  active: boolean;
}) => {
  const stroke = NEUTRAL;
  const common = {
    fill: active ? stroke : "none",
    stroke,
    strokeOpacity: active ? 0.9 : variant === "bid" ? 0.4 : 0.55,
    strokeWidth: 1.25,
  };
  if (variant === "bid") {
    const r = active ? 4 : 3;
    return (
      <path d={`M${cx},${cy - r}L${cx + r},${cy}L${cx},${cy + r}L${cx - r},${cy}Z`} {...common} />
    );
  }
  return <circle cx={cx} cy={cy} r={active ? 3.5 : 2.75} {...common} />;
};

/**
 * The one time-series chart. Single series reads like a stock chart (hero
 * readout, crosshair, drag-to-measure); several series share a
 * y axis in dollars or in percent change from the window's start.
 */
const StockChart = (props: StockChartProps) => {
  const {
    format: formatProp,
    height = "h-[320px]",
    range: rangeProp,
    onRangeChange,
    defaultRange = "1Y",
    header,
    rangeOptions = CHART_RANGES,
    label = "Time series chart",
    className,
    volume,
    volumeLabel = "sales",
    markers,
    compact = false,
  } = props;
  const layout = useMemo(() => layoutFor(compact), [compact]);

  const isMulti = props.series != null;
  const mode = props.series ? (props.mode ?? "price") : "price";
  const percent = isMulti && mode === "percent";
  const format: ValueFormat = percent ? PERCENT_FORMAT : (formatProp ?? USD_FORMAT);

  const gradientId = `stock-${useId().replace(/:/g, "")}`;

  // ---- range -------------------------------------------------------------
  const [innerRange, setInnerRange] = useState<RangeKey>(defaultRange);
  const range = rangeProp ?? innerRange;
  const setRange = (next: RangeKey) => {
    setInnerRange(next);
    onRangeChange?.(next);
  };

  // ---- data --------------------------------------------------------------
  const inputs = useMemo<ChartSeries[]>(
    () => props.series ?? [{ id: "v", name: label, points: props.points }],
    [props.series, props.points, label],
  );

  const prepared = useMemo(
    () =>
      inputs.map((s) =>
        s.points
          .map((p): Prepared => ({ ms: isoToMs(p.t), v: p.v }))
          .filter((p) => Number.isFinite(p.v))
          .sort((a, b) => a.ms - b.ms),
      ),
    [inputs],
  );

  const allTimes = useMemo(
    () => [...new Set(prepared.flatMap((s) => s.map((p) => p.ms)))].sort((a, b) => a - b),
    [prepared],
  );

  const latestMs = allTimes[allTimes.length - 1];
  const months = monthsIn(range, new Date(latestMs ?? Date.now()));

  const markerRows = useMemo<Dot[]>(
    () =>
      isMulti || !markers
        ? []
        : markers
            .map((m): Dot => ({ ...m, ms: isoToMs(m.t) }))
            .filter((m) => Number.isFinite(m.ms) && Number.isFinite(m.v)),
    [markers, isMulti],
  );
  const volumeByMonth = useMemo(() => {
    const out = new Map<number, number>();
    if (isMulti || !volume) return out;
    for (const p of volume) {
      const ms = isoToMs(msToIsoMonth(isoToMs(p.t)));
      out.set(ms, (out.get(ms) ?? 0) + p.v);
    }
    return out;
  }, [volume, isMulti]);

  const view = useMemo(() => {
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

    // The axis follows the line, with headroom for the dots: sales inside the
    // padded band are drawn, the rest (a $260k outlier on a $90k model) are left
    // off rather than allowed to flatten the line. Volume bars take the bottom
    // of the plot, so the floor drops to keep the line clear of them.
    const dots: Dot[] = [];
    if (!isMulti) {
      const span = hi - lo || Math.abs(hi) * 0.1 || 1;
      const floor = lo - span * MARKER_PAD - (volume ? span * VOLUME_SHARE * 1.5 : 0);
      const ceil = hi + span * MARKER_PAD;
      const monthEnd = to + 31 * DAY_MS;
      for (const m of markerRows) {
        if (m.ms < from || m.ms >= monthEnd) continue;
        if (m.v < floor || m.v > ceil) continue;
        dots.push({ ...m, ms: Math.min(m.ms, to) });
      }
      if (dots.length > 0 || volume) {
        lo = floor;
        hi = ceil;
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
  }, [allTimes, months, prepared, inputs, percent, isMulti, markerRows, compact, volume]);

  const defs = useMemo<SeriesDef[]>(
    () =>
      inputs.map((s, i) =>
        isMulti
          ? { id: s.id, ...seriesStyle(i) }
          : { id: s.id, stroke: view?.up === false ? DOWN : UP },
      ),
    [inputs, isMulti, view?.up],
  );

  // ---- interaction -------------------------------------------------------
  const [plot, setPlot] = useState<PlotRect | null>(null);
  const onPlot = useCallback(
    (r: PlotRect) =>
      setPlot((prev) =>
        prev &&
        prev.x === r.x &&
        prev.y === r.y &&
        prev.width === r.width &&
        prev.height === r.height
          ? prev
          : r,
      ),
    [],
  );
  const [hover, setHover] = useState<number | null>(null);
  const [pointerY, setPointerY] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [markerHover, setMarkerHover] = useState<number | null>(null);
  const drag = useRef<{ x: number; idx: number; id: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // A new window invalidates indexes held against the old one.
  useEffect(() => {
    setHover(null);
    setAnchor(null);
    setMeasuring(false);
    setMarkerHover(null);
    drag.current = null;
  }, [view?.times]);

  const xToIndex = (clientX: number): { idx: number; x: number } | null => {
    if (!view || !plot || !boxRef.current) return null;
    const rect = boxRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, plot.x), plot.x + plot.width);
    const [d0, d1] = view.xDomain;
    const t = d0 + ((x - plot.x) / plot.width) * (d1 - d0);
    return { idx: nearestIndex(view.times, t), x };
  };

  /** Index into `view.dots` of the sale within reach of the pointer, if any. */
  const nearestDot = (x: number, y: number): number | null => {
    if (!view || !plot || view.dots.length === 0) return null;
    const [d0, d1] = view.xDomain;
    let best: number | null = null;
    let bestD = MARKER_REACH;
    view.dots.forEach((m, i) => {
      const mx = plot.x + ((m.ms - d0) / (d1 - d0)) * plot.width;
      const my =
        plot.y + (1 - (m.v - view.yDomain[0]) / (view.yDomain[1] - view.yDomain[0])) * plot.height;
      const dist = Math.hypot(mx - x, my - y);
      if (dist <= bestD) {
        bestD = dist;
        best = i;
      }
    });
    return best;
  };

  const inPlot = (e: PointerEvent) => {
    if (!plot || !boxRef.current) return false;
    const rect = boxRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!view || e.button !== 0) return;
    const hit = xToIndex(e.clientX);
    if (!hit) return;
    setHover(hit.idx);
    if (e.pointerType === "touch") return; // touch scrubs rather than measuring
    if (!inPlot(e)) return;
    drag.current = { x: hit.x, idx: hit.idx, id: e.pointerId };
    setAnchor(hit.idx);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const hit = xToIndex(e.clientX);
    if (!hit) return;
    setHover(hit.idx);
    if (boxRef.current) {
      const rect = boxRef.current.getBoundingClientRect();
      const y = e.clientY - rect.top;
      setPointerY(y);
      setMarkerHover(drag.current ? null : nearestDot(e.clientX - rect.left, y));
    }
    const d = drag.current;
    if (d && !measuring && Math.abs(hit.x - d.x) > DRAG_THRESHOLD) setMeasuring(true);
  };

  const endDrag = (e: PointerEvent, commit: boolean) => {
    const d = drag.current;
    if (d && e.currentTarget.hasPointerCapture?.(d.id)) e.currentTarget.releasePointerCapture(d.id);
    drag.current = null;
    setAnchor(null);
    setMeasuring(false);
    if (e.pointerType === "touch") setHover(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!view) return;
    const last = view.times.length - 1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const from = hover ?? last;
      setHover(Math.min(last, Math.max(0, from + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Home") setHover(0);
    else if (e.key === "End") setHover(last);
    else if (e.key === "Escape") setHover(null);
  };

  // ---- readout -----------------------------------------------------------
  const readout = useMemo<ChartReadout>(() => {
    const base = { range };
    const counts = !isMulti && volume != null;
    const volumeAt = (t: number) => (counts ? (volumeByMonth.get(t) ?? 0) : null);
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

    const idle = `over ${rangeLabel(range)}`;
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
      date: idle,
      t: null,
      isHover: false,
      isMeasuring: false,
      volume: volumeAt(view.times[view.times.length - 1]),
      marker: null,
    };
  }, [view, range, hover, anchor, measuring, isMulti, volume, volumeByMonth, markerHover]);

  // ---- text alternative ---------------------------------------------------
  // What the chart shows, as a sentence: screen readers get the window's start,
  // end, change, high and low without walking the line month by month.
  const summaryId = `${gradientId}-summary`;
  const summary = useMemo(() => {
    if (!view) return "";
    const span = `${formatMonthYear(view.times[0])} to ${formatMonthYear(view.times[view.times.length - 1])}`;
    const parts = view.rows.map((row, i) => {
      const vals = row.plotted;
      if (vals.length === 0) return "";
      const first = vals[0];
      const last = vals[vals.length - 1];
      const name = isMulti ? `${inputs[i]?.name ?? "Series"}: ` : "";
      if (percent) return `${name}${format.value(last)}`;
      let hiAt = 0;
      let loAt = 0;
      vals.forEach((v, j) => {
        if (v > vals[hiAt]) hiAt = j;
        if (v < vals[loAt]) loAt = j;
      });
      return (
        `${name}${format.value(first)} to ${format.value(last)} (${formatPct(changeBetween(first, last))}); ` +
        `high ${format.value(vals[hiAt])} in ${formatMonthYear(row.vis[hiAt].ms)}, ` +
        `low ${format.value(vals[loAt])} in ${formatMonthYear(row.vis[loAt].ms)}`
      );
    });
    return `Monthly, ${span}. ${parts.filter(Boolean).join(". ")}.`;
  }, [view, isMulti, inputs, percent, format]);

  // ---- range buttons -----------------------------------------------------
  const disabledKeys = useMemo(
    () =>
      rangeOptions.filter((key) => {
        if (key === "All") return false;
        const m = monthsIn(key, new Date(latestMs ?? Date.now()));
        return m < 1 || allTimes.length < m;
      }),
    [rangeOptions, allTimes, latestMs],
  );

  const defaultHeader = (r: ChartReadout) => (
    <div
      className={cn(
        "flex items-end justify-between gap-4",
        compact ? "min-h-[28px]" : "min-h-[44px]",
      )}
    >
      <div className="flex items-baseline gap-3">
        {r.value != null && (
          <span
            className={cn(
              "font-mono leading-none tracking-[-0.03em] tabular-nums text-foreground",
              compact ? "text-lg" : "text-[28px]",
            )}
          >
            {format.value(r.value)}
          </span>
        )}
        {r.change != null && <DeltaBadge value={r.change} className="font-mono text-sm" />}
      </div>
      <span className="text-right font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground tabular-nums">
        {r.marker && (
          <span className="mr-3 normal-case tracking-normal text-foreground">
            {r.marker.variant === "bid" ? "Bid to" : "Sold"} {format.value(r.marker.v)} ·{" "}
            {formatSaleDate(r.marker.t)}
            {r.marker.label ? ` · ${r.marker.label}` : ""}
          </span>
        )}
        {r.volume != null && (
          <span className="mr-3 normal-case tracking-normal">
            {r.volume.toLocaleString("en-US")} {volumeLabel}
          </span>
        )}
        {r.date}
      </span>
    </div>
  );

  // ---- overlay geometry --------------------------------------------------
  const px = (t: number) =>
    view && plot
      ? plot.x + ((t - view.xDomain[0]) / (view.xDomain[1] - view.xDomain[0])) * plot.width
      : 0;
  const py = (v: number) =>
    view && plot
      ? plot.y + (1 - (v - view.yDomain[0]) / (view.yDomain[1] - view.yDomain[0])) * plot.height
      : 0;

  const yStep = view ? tickStep(view.yTicks) : 0;
  const axisFormat = useCallback(
    (v: number) => (format.axisAt ? format.axisAt(v, yStep) : format.axis(v)),
    [format, yStep],
  );

  const volumeBars = useMemo(() => {
    if (!view || !plot || !volume || isMulti) return [];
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
  }, [view, plot, volume, volumeByMonth, isMulti]);
  const hoverMonth = view && hover != null ? view.times[hover] : null;

  const hoverT = view && hover != null ? view.times[hover] : null;
  const active = view && hoverT != null && plot ? { t: hoverT, x: px(hoverT) } : null;
  const heightStyle = typeof height === "number" ? { height } : undefined;
  const heightClass = typeof height === "string" ? height : undefined;

  const multiRows =
    view && active && isMulti
      ? inputs.flatMap((s, i) => {
          const v = view.rows[i].byMs.get(active.t);
          return v == null
            ? []
            : [
                {
                  dataKey: s.id,
                  name: s.name,
                  value: v,
                  color: defs[i].stroke,
                  dash: defs[i].strokeDasharray,
                },
              ];
        })
      : [];

  const singleValue = view && active && !isMulti ? view.rows[0].byMs.get(active.t) : undefined;
  const measureBand =
    measuring && view && anchor != null && hover != null
      ? ([view.times[Math.min(anchor, hover)], view.times[Math.max(anchor, hover)]] as [
          number,
          number,
        ])
      : null;

  const pill =
    "pointer-events-none absolute z-10 whitespace-nowrap rounded border border-border bg-popover px-1.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums text-foreground";

  return (
    <div className={cn("w-full", className)}>
      <div aria-live="off" className="mb-3">
        {(header ?? defaultHeader)(readout)}
      </div>

      {view ? (
        <div
          ref={boxRef}
          role="group"
          aria-label={`${label}. Use the left and right arrow keys to read each month.`}
          aria-describedby={summaryId}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, true)}
          onPointerCancel={(e) => endDrag(e, false)}
          onPointerLeave={(e) => {
            if (!drag.current) {
              setHover(null);
              setPointerY(null);
            }
            if (e.pointerType === "touch") setHover(null);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setHover(null)}
          data-testid="stock-chart"
          className={cn(
            "stock-chart relative w-full touch-pan-y select-none font-mono tabular-nums outline-none",
            "focus-visible:ring-1 focus-visible:ring-ring rounded-sm",
            measuring ? "cursor-col-resize" : "cursor-crosshair",
            heightClass,
          )}
          style={heightStyle}
        >
          <p id={summaryId} className="sr-only">
            {summary}
          </p>
          {/* Underlay: volume bars and sale dots sit behind the line. */}
          {plot && (volume || view.dots.length > 0) && (
            <svg
              aria-hidden
              className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
            >
              {volumeBars.map((b) => (
                <rect
                  key={b.t}
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  fill={NEUTRAL}
                  fillOpacity={hoverT != null && b.t === hoverMonth ? 0.28 : 0.13}
                />
              ))}
              {view.dots.map((m, i) => (
                <DotMark
                  key={`${m.t}-${m.v}-${i}`}
                  cx={px(m.ms)}
                  cy={py(m.v)}
                  variant={m.variant}
                  active={markerHover === i}
                />
              ))}
            </svg>
          )}
          <div className="absolute inset-0 z-[1]">
            <ChartBody
              data={view.data}
              series={defs}
              area={!isMulti}
              gradientId={gradientId}
              xDomain={view.xDomain}
              yDomain={view.yDomain}
              xTicks={view.xTicks}
              xStep={view.xStep}
              yTicks={view.yTicks}
              formatAxis={axisFormat}
              layout={layout}
              plot={plot}
              baseline={isMulti ? (percent ? 0 : null) : (view.rows[0].vis[0]?.v ?? null)}
              selection={measureBand}
              onPlot={onPlot}
              showDots={view.times.length <= SPARSE_POINTS}
            />
          </div>

          {plot && active && (
            <>
              <svg
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                <line
                  x1={Math.round(active.x) + 0.5}
                  x2={Math.round(active.x) + 0.5}
                  y1={plot.y}
                  y2={plot.y + plot.height}
                  stroke={HAIRLINE}
                  strokeDasharray="3 3"
                />
                {!isMulti && singleValue != null && (
                  <>
                    <line
                      x1={plot.x}
                      x2={plot.x + plot.width}
                      y1={Math.round(py(singleValue)) + 0.5}
                      y2={Math.round(py(singleValue)) + 0.5}
                      stroke={HAIRLINE}
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={active.x}
                      cy={py(singleValue)}
                      r={3.5}
                      fill={defs[0].stroke}
                      stroke="hsl(var(--background))"
                      strokeWidth={2}
                    />
                  </>
                )}
                {isMulti &&
                  multiRows.map((r) => (
                    <circle
                      key={r.dataKey}
                      cx={active.x}
                      cy={py(r.value)}
                      r={3.5}
                      fill={r.color}
                      stroke="hsl(var(--background))"
                      strokeWidth={2}
                    />
                  ))}
              </svg>

              <div
                className={pill}
                style={{
                  top: plot.y + plot.height + 6,
                  left: Math.min(
                    Math.max(active.x, 28),
                    plot.x + plot.width + layout.yAxisWidth - 28,
                  ),
                  transform: "translateX(-50%)",
                  height: layout.xAxisHeight - 8,
                }}
              >
                {formatMonthYear(active.t)}
              </div>

              {!isMulti && singleValue != null && (
                <div
                  className={pill}
                  style={{
                    top: py(singleValue) - 10,
                    left: plot.x + plot.width + 4,
                    minWidth: layout.yAxisWidth - 8,
                  }}
                >
                  {format.value(singleValue)}
                </div>
              )}

              {isMulti && multiRows.length > 0 && (
                <div
                  className="pointer-events-none absolute z-10 min-w-[180px] max-w-[260px]"
                  style={{
                    top: plot.y + 8,
                    left: active.x,
                    transform:
                      active.x > plot.x + plot.width / 2
                        ? "translateX(calc(-100% - 14px))"
                        : "translateX(14px)",
                  }}
                >
                  <RankedSeriesTooltip
                    label={formatMonthLong(active.t)}
                    rows={multiRows}
                    format={format.value}
                  />
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <PanelMessage className={cn("flex items-center justify-center", heightClass)}>
          {EMPTY_MESSAGE}
        </PanelMessage>
      )}

      <div
        className={cn("mt-2 flex items-center gap-3", compact ? "justify-end" : "justify-between")}
      >
        {!compact && (
          <RangeChips
            value={range}
            onChange={setRange}
            options={rangeOptions}
            disabledKeys={disabledKeys}
            label={`${label} time range`}
            className="font-mono"
          />
        )}
        <div className="flex items-center gap-3">
          {view && !compact && (
            <span className="hidden font-mono text-[11px] text-muted-foreground md:inline">
              Drag to measure
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default StockChart;
