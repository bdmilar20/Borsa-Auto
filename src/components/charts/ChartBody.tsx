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
import { formatTick } from "@/lib/timeAxis";
import { CHART_MARGIN, X_AXIS_HEIGHT, Y_AXIS_WIDTH } from "./layout";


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
  onPlot: (rect: PlotRect) => void;
}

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

const AXIS_TICK = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };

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
  onPlot,
}: ChartBodyProps) {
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
          tickFormatter={(t: number) => formatTick(t, xStep)}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          height={X_AXIS_HEIGHT}
          allowDataOverflow
        />
        <YAxis
          orientation="right"
          type="number"
          domain={yDomain}
          ticks={yTicks}
          interval={0}
          tickFormatter={formatAxis}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          width={Y_AXIS_WIDTH}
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
            dot={false}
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
              dot={false}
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
