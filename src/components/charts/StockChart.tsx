import { useCallback, useId, useMemo, useState } from "react";
import PanelMessage from "@/components/shared/PanelMessage";
import RangeChips from "@/components/shared/RangeChips";
import { seriesStyle } from "@/lib/seriesPalette";
import { CHART_RANGES, SPARSE_POINTS, RangeKey, monthsIn } from "@/lib/marketMetrics";
import { isoToMs, msToIsoMonth } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";
import ChartBody, { SeriesDef } from "./ChartBody";
import ChartCrosshair, { type CrosshairRow } from "./ChartCrosshair";
import ChartUnderlay from "./ChartUnderlay";
import ReadoutHeader from "./ReadoutHeader";
import { layoutFor } from "./layout";
import { tickStep } from "./niceTicks";
import { useChartPointer } from "@/hooks/use-chart-pointer";
import { PERCENT_FORMAT, USD_FORMAT } from "./adapters";
import {
  buildView,
  describeView,
  readoutFor,
  volumeBarsFor,
  type Dot,
  type Prepared,
} from "./stockChartModel";
import type { ChartHeader, ChartMarker, ChartPoint, ChartReadout, ChartSeries, ValueFormat, VolumePoint } from "./types";

export const EMPTY_MESSAGE = "Needs two months of sales to draw a chart";

const UP = "hsl(var(--up))";
const DOWN = "hsl(var(--down))";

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
          .map((p): Prepared => ({ ms: isoToMs(p.t), v: p.v, n: p.n }))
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

  const view = useMemo(
    () =>
      buildView({
        allTimes,
        months,
        prepared,
        inputs,
        percent,
        isMulti,
        markerRows,
        compact,
        hasVolume: Boolean(volume),
      }),
    [allTimes, months, prepared, inputs, percent, isMulti, markerRows, compact, volume],
  );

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
  const { plot, onPlot, hover, anchor, measuring, markerHover, boxRef, handlers } = useChartPointer(view);

  // ---- readout -----------------------------------------------------------
  const readout = useMemo<ChartReadout>(() => {
    const counts = !isMulti && volume != null;
    return readoutFor(view, {
      range,
      hover,
      anchor,
      measuring,
      isMulti,
      markerHover,
      volumeAt: (t) => (counts ? (volumeByMonth.get(t) ?? 0) : null),
    });
  }, [view, range, hover, anchor, measuring, isMulti, volume, volumeByMonth, markerHover]);

  const summaryId = `${gradientId}-summary`;
  const summary = useMemo(
    () => describeView(view, { isMulti, inputs, percent, format }),
    [view, isMulti, inputs, percent, format],
  );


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

  const volumeBars = useMemo(
    () => (view && plot && volume && !isMulti ? volumeBarsFor(view, plot, volumeByMonth) : []),
    [view, plot, volume, volumeByMonth, isMulti],
  );

  const hoverT = view && hover != null ? view.times[hover] : null;
  const active = view && hoverT != null && plot ? { t: hoverT, x: px(hoverT) } : null;
  const heightStyle = typeof height === "number" ? { height } : undefined;
  const heightClass = typeof height === "string" ? height : undefined;

  const multiRows: CrosshairRow[] =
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

  return (
    <div className={cn("w-full", className)}>
      <div aria-live="off" className="mb-3">
        {header ? (
          header(readout)
        ) : (
          <ReadoutHeader readout={readout} format={format} compact={compact} volumeLabel={volumeLabel} />
        )}
      </div>

      {view ? (
        <div
          ref={boxRef}
          role="group"
          aria-label={`${label}. Use the left and right arrow keys to read each month.`}
          aria-describedby={summaryId}
          tabIndex={0}
          {...handlers}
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
          {plot && (volume || view.dots.length > 0) && (
            <ChartUnderlay
              bars={volumeBars}
              dots={view.dots}
              px={px}
              py={py}
              hoverT={hoverT}
              markerHover={markerHover}
            />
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
            <ChartCrosshair
              plot={plot}
              layout={layout}
              active={active}
              py={py}
              format={format}
              single={singleValue != null ? { value: singleValue, stroke: defs[0].stroke } : undefined}
              multiRows={multiRows}
            />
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
