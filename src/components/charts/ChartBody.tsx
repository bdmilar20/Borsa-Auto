import { memo } from "react";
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
} from "recharts";
import { usePlotAreaSync } from "@/hooks/use-plot-area-sync";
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
  area: boolean;
  gradientId: string;
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: number[];
  xStep: number;
  yTicks: number[];
  formatAxis: (v: number) => string;
  baseline: number | null;
  selection: [number, number] | null;
  layout: ChartLayout;
  plot: PlotRect | null;
  onPlot: (rect: PlotRect) => void;
  showDots?: boolean;
}

const LABEL_HALF = 24;

const PlotBridge = ({ onPlot }: { onPlot: (rect: PlotRect) => void }) => {
  usePlotAreaSync(onPlot);
  return null;
};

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
    const anchor = plot ? tickAnchor(x, plot.x, plot.x + plot.width, LABEL_HALF) : "middle";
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
