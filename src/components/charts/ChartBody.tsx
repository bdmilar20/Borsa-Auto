import { memo, useLayoutEffect } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
  usePlotArea,
} from "recharts";
import { formatTick, tickAnchor, tickCollides } from "@/lib/timeAxis";
import { CHART_MARGIN, type ChartLayout } from "./layout";

export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SeriesDef {
  id: string;
  stroke: string;
  strokeDasharray?: string;
}

export interface ChartBodyProps {
  data: Record<string, number | undefined>[];
  series: SeriesDef[];
  /** Single-series charts draw an area under the line. */
  area: boolean;
  gradientId: string;
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: number[];
  xStep: number;
  yTicks: number[];
  formatAxis: (v: number) => string;
  /** Dashed reference value: the window's first value, or 0 in percent mode. */
  baseline: number | null;
  /** Measure-mode span, drawn as a shaded band. */
  selection: [number, number] | null;
  layout: ChartLayout;
  /** Resolved plot area; edge x labels align inward so none is clipped. */
  plot: PlotRect | null;
  onPlot: (rect: PlotRect) => void;
  /**
   * Mark every observation. Set on windows holding only a handful of monthly
   * points, where a bare line implies a continuous series that is not there.
   */
  showDots?: boolean;
}

/** Room a centred tick label needs on each side of its tick, in px. */
const LABEL_HALF = 24;

/** Reports Recharts' resolved plot area so the overlay and pointer maths share it. */
const PlotBridge = ({ onPlot }: { onPlot: (rect: PlotRect) => void }) => {
  const area = usePlotArea();
  const x = area?.x;
  const y = area?.y;
  const width = area?.width;
  const height = area?.height;
  useLayoutEffect(() => {
    if (x == null || y == null || width == null || height == null) return;
    onPlot({ x, y, width, height });
  }, [x, y, width, height, onPlot]);
  return null;
};

/**
 * The static drawing: axes, grid, lines. Memoised so a hover (which only moves
 * the crosshair overlay) never re-renders it; only a drag re-renders it, for
 * the selection band.
 */
const ChartBody = memo(function ChartBody({
  data,
  series,
  area,
  gradientId,
  xDomain,
  yDomain,
  xTicks,
  xStep,
  yTicks,
  formatAxis,
  baseline,
  selection,
  layout,
  plot,
  onPlot,
  showDots = false,
}: ChartBodyProps) {
  const axisTick = { fontSize: layout.fontSize, fill: "hsl(var(--muted-foreground))" };
  const renderXTick = (p: {
    x?: number | string;
    y?: number | string;
    payload?: { value: number | string };
  }) => {
    const x = Number(p.x ?? 0);
    // Keep labels inside the plot: left-align one that would spill past the
    // left edge, right-align one that would spill past the right.
    const anchor = plot ? tickAnchor(x, plot.x, plot.x + plot.width, LABEL_HALF) : "middle";
    // On a narrow chart an edge label shifted inward can land on its
    // neighbour ("Jan '26" over "Apr '26"); drop it rather than overprint.
    if (plot && anchor !== "middle") {
      const i = xTicks.indexOf(Number(p.payload?.value));
      const n = xTicks[anchor === "start" ? i + 1 : i - 1];
      const span = xDomain[1] - xDomain[0];
      const nx = n == null || span <= 0 ? undefined : plot.x + ((n - xDomain[0]) / span) * plot.width;
      if (tickCollides(x, anchor, nx, LABEL_HALF)) return <g />;
    }
    return (
      <text
        x={x}
        y={Number(p.y ?? 0)}
        dy="0.71em"
        textAnchor={anchor}
        fontSize={layout.fontSize}
        fill="hsl(var(--muted-foreground))"
      >
        {formatTick(Number(p.payload?.value ?? 0), xStep)}
      </text>
    );
  };
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/* accessibilityLayer is off: it puts tabIndex=0 on the svg, which is
          the box that appeared on click. StockChart owns keyboard focus. */}
      <ComposedChart
        data={data}
        margin={CHART_MARGIN}
        accessibilityLayer={false}
        style={{ outline: "none" }}
      >
        <PlotBridge onPlot={onPlot} />
        {area && (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={series[0].stroke} stopOpacity={0.12} />
              <stop offset="100%" stopColor={series[0].stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
        )}
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.7} />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={xDomain}
          ticks={xTicks}
          interval={0}
          tick={renderXTick}
          tickLine={false}
          axisLine={false}
          tickMargin={layout.fontSize > 10 ? 8 : 5}
          height={layout.xAxisHeight}
          allowDataOverflow
        />
        <YAxis
          orientation="right"
          type="number"
          domain={yDomain}
          ticks={yTicks}
          interval={0}
          tickFormatter={formatAxis}
          tick={axisTick}
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          width={layout.yAxisWidth}
          allowDataOverflow
        />
        {baseline != null && (
          <ReferenceLine
            y={baseline}
            stroke="hsl(var(--muted-foreground))"
            strokeOpacity={0.45}
            strokeDasharray="2 4"
            ifOverflow="hidden"
          />
        )}
        {selection && (
          <ReferenceArea
            x1={selection[0]}
            x2={selection[1]}
            fill="hsl(var(--foreground))"
            fillOpacity={0.06}
            stroke="none"
            ifOverflow="hidden"
          />
        )}
        {area ? (
          <Area
            type="linear"
            dataKey={series[0].id}
            stroke={series[0].stroke}
            strokeWidth={1.75}
            fill={`url(#${gradientId})`}
            dot={showDots ? { r: 2.5, fill: series[0].stroke, stroke: "none" } : false}
            activeDot={false}
            isAnimationActive={false}
          />
        ) : (
          series.map((s) => (
            <Line
              key={s.id}
              type="linear"
              dataKey={s.id}
              stroke={s.stroke}
              strokeDasharray={s.strokeDasharray}
              strokeWidth={1.6}
              dot={showDots ? { r: 2.5, fill: s.stroke, stroke: "none" } : false}
              activeDot={false}
              isAnimationActive={false}
            />
          ))
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
});

export default ChartBody;
