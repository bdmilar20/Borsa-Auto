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
  RangeKey,
  changeBetween,
  changeOver,
  monthsIn,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";
import { formatMonthLong, formatMonthYear, isoToMs, timeTicks } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";
import ChartBody, { PlotRect, SeriesDef } from "./ChartBody";
import { X_AXIS_HEIGHT, Y_AXIS_WIDTH } from "./layout";
import { niceTicks } from "./niceTicks";
import { PERCENT_FORMAT, USD_FORMAT } from "./adapters";
import type { ChartHeader, ChartPoint, ChartReadout, ChartSeries, ValueFormat } from "./types";

export const EMPTY_MESSAGE = "Needs two months of sales to draw a chart";

const UP = "hsl(var(--up))";
const DOWN = "hsl(var(--down))";
const HAIRLINE = "hsl(var(--muted-foreground) / 0.5)";
/** Pointer travel, in px, before a press becomes a drag. */
const DRAG_THRESHOLD = 4;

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
}

export type StockChartProps = StockChartBase &
  (
    | { points: ChartPoint[]; series?: undefined; mode?: undefined }
    | { series: ChartSeries[]; points?: undefined; mode?: "price" | "percent" }
  );

interface Prepared {
  ms: number;
  v: number;
}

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

/**
 * The one time-series chart. Single series reads like a stock chart (hero
 * readout, crosshair, drag-to-measure, drag-to-zoom); several series share a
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
  } = props;

  const isMulti = props.series != null;
  const mode = props.series ? (props.mode ?? "price") : "price";
  const percent = isMulti && mode === "percent";
  const format: ValueFormat = percent ? PERCENT_FORMAT : (formatProp ?? USD_FORMAT);

  const gradientId = `stock-${useId().replace(/:/g, "")}`;

  // ---- range + zoom ------------------------------------------------------
  const [innerRange, setInnerRange] = useState<RangeKey>(defaultRange);
  const range = rangeProp ?? innerRange;
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const setRange = (next: RangeKey) => {
    setInnerRange(next);
    setZoom(null);
    onRangeChange?.(next);
  };
  useEffect(() => setZoom(null), [range]);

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

  const view = useMemo(() => {
    if (allTimes.length === 0) return null;
    const windowed = windowOf(allTimes, months);
    let from = windowed[0];
    let to = allTimes[allTimes.length - 1];
    if (zoom) [from, to] = zoom;
    const times = allTimes.filter((t) => t >= from && t <= to);
    if (times.length < 2) return null;

    const rows = prepared.map((s) => {
      const vis = s.filter((p) => p.ms >= from && p.ms <= to);
      const plotted = percent ? toPercentChange(vis.map((p) => p.v)) : vis.map((p) => p.v);
      return { vis, plotted, byMs: new Map(vis.map((p, i) => [p.ms, plotted[i]])) };
    });

    const data = times.map((t) => {
      const row: Record<string, number | undefined> = { t };
      inputs.forEach((s, i) => {
        row[s.id] = rows[i].byMs.get(t);
      });
      return row;
    });

    const all = rows.flatMap((r) => r.plotted);
    const lo = percent ? Math.min(0, ...all) : Math.min(...all);
    const hi = percent ? Math.max(0, ...all) : Math.max(...all);
    const yTicks = niceTicks(lo, hi, 5);

    const first = rows[0].vis[0]?.v;
    const last = rows[0].vis[rows[0].vis.length - 1]?.v;
    const up = isMulti || first == null || last == null ? true : last >= first;

    const { ticks: xTicks, step: xStep } = timeTicks(times[0], times[times.length - 1]);
    return {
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
  }, [allTimes, months, zoom, prepared, inputs, percent, isMulti]);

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
        prev && prev.x === r.x && prev.y === r.y && prev.width === r.width && prev.height === r.height
          ? prev
          : r,
      ),
    [],
  );
  const [hover, setHover] = useState<number | null>(null);
  const [pointerY, setPointerY] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const drag = useRef<{ x: number; idx: number; id: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // A new window or zoom invalidates indexes held against the old one.
  useEffect(() => {
    setHover(null);
    setAnchor(null);
    setMeasuring(false);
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
    if (e.pointerType === "touch") return; // touch scrubs, never zooms
    if (!inPlot(e)) return;
    drag.current = { x: hit.x, idx: hit.idx, id: e.pointerId };
    setAnchor(hit.idx);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const hit = xToIndex(e.clientX);
    if (!hit) return;
    setHover(hit.idx);
    if (boxRef.current) setPointerY(e.clientY - boxRef.current.getBoundingClientRect().top);
    const d = drag.current;
    if (d && !measuring && Math.abs(hit.x - d.x) > DRAG_THRESHOLD) setMeasuring(true);
  };

  const endDrag = (e: PointerEvent, commit: boolean) => {
    const d = drag.current;
    if (d && e.currentTarget.hasPointerCapture?.(d.id)) e.currentTarget.releasePointerCapture(d.id);
    if (commit && measuring && view && anchor != null && hover != null && anchor !== hover) {
      const [a, b] = anchor < hover ? [anchor, hover] : [hover, anchor];
      // Two points at least, or there is nothing to draw.
      if (b - a >= 1) setZoom([view.times[a], view.times[b]]);
    }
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
    else if (e.key === "Escape") {
      setHover(null);
      setZoom(null);
    }
  };

  // ---- readout -----------------------------------------------------------
  const readout = useMemo<ChartReadout>(() => {
    const base = { range, zoomed: zoom != null };
    if (!view) return { ...base, value: null, change: null, date: rangeLabel(range), t: null, isHover: false, isMeasuring: false };

    const idle = zoom
      ? `${formatMonthYear(view.times[0])} → ${formatMonthYear(view.times[view.times.length - 1])}`
      : `over ${rangeLabel(range)}`;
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
    };
  }, [view, zoom, range, hover, anchor, measuring, isMulti]);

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
    <div className="flex min-h-[44px] items-end justify-between gap-4">
      <div className="flex items-baseline gap-3">
        {r.value != null && (
          <span className="font-mono text-[28px] leading-none tracking-[-0.03em] tabular-nums text-foreground">
            {format.value(r.value)}
          </span>
        )}
        {r.change != null && <DeltaBadge value={r.change} className="font-mono text-sm" />}
      </div>
      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground tabular-nums">
        {r.date}
      </span>
    </div>
  );

  // ---- overlay geometry --------------------------------------------------
  const px = (t: number) =>
    view && plot ? plot.x + ((t - view.xDomain[0]) / (view.xDomain[1] - view.xDomain[0])) * plot.width : 0;
  const py = (v: number) =>
    view && plot
      ? plot.y + (1 - (v - view.yDomain[0]) / (view.yDomain[1] - view.yDomain[0])) * plot.height
      : 0;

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
            : [{ dataKey: s.id, name: s.name, value: v, color: defs[i].stroke, dash: defs[i].strokeDasharray }];
        })
      : [];

  const singleValue = view && active && !isMulti ? view.rows[0].byMs.get(active.t) : undefined;
  const measureBand =
    measuring && view && anchor != null && hover != null
      ? ([view.times[Math.min(anchor, hover)], view.times[Math.max(anchor, hover)]] as [number, number])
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
          onDoubleClick={() => setZoom(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setHover(null)}
          data-testid="stock-chart"
          className={cn(
            "stock-chart relative w-full touch-pan-y select-none font-mono tabular-nums outline-none",
            "focus-visible:ring-1 focus-visible:ring-ring/50 rounded-sm",
            measuring ? "cursor-col-resize" : "cursor-crosshair",
            heightClass,
          )}
          style={heightStyle}
        >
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
            formatAxis={format.axis}
            baseline={isMulti ? (percent ? 0 : null) : (view.rows[0].vis[0]?.v ?? null)}
            selection={measureBand}
            onPlot={onPlot}
          />

          {plot && active && (
            <>
              <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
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
                  left: Math.min(Math.max(active.x, 28), plot.x + plot.width + Y_AXIS_WIDTH - 28),
                  transform: "translateX(-50%)",
                  height: X_AXIS_HEIGHT - 8,
                }}
              >
                {formatMonthYear(active.t)}
              </div>

              {!isMulti && singleValue != null && (
                <div
                  className={pill}
                  style={{ top: py(singleValue) - 10, left: plot.x + plot.width + 4, minWidth: Y_AXIS_WIDTH - 8 }}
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
                      active.x > plot.x + plot.width / 2 ? "translateX(calc(-100% - 14px))" : "translateX(14px)",
                  }}
                >
                  <RankedSeriesTooltip label={formatMonthLong(active.t)} rows={multiRows} format={format.value} />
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

      <div className="mt-2 flex items-center justify-between gap-3">
        <RangeChips
          value={range}
          onChange={setRange}
          options={rangeOptions}
          disabledKeys={disabledKeys}
          label={`${label} time range`}
          className="font-mono"
        />
        <div className="flex items-center gap-3">
          {zoom && (
            <button
              type="button"
              onClick={() => setZoom(null)}
              className="rounded font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Reset zoom
            </button>
          )}
          {!zoom && view && (
            <span className="hidden font-mono text-[11px] text-muted-foreground/60 md:inline">
              Drag to measure and zoom
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default StockChart;
