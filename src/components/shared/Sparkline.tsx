import { useId } from "react";
import { AreaChart, Area, YAxis, ResponsiveContainer } from "recharts";

interface SparklineProps {
  data: number[];
  positive: boolean;
  width?: number | string;
  height?: number;
  /**
   * Shared y-domain, in the same units as the plotted series. Pass this whenever
   * several sparklines sit in a column and are meant to be compared — without
   * it Recharts auto-fits each chart to its own range, so a 1% move and a 40%
   * move draw the identical full-height swoop.
   */
  domain?: [number, number];
  /**
   * Plot percent change from the first point instead of raw values. Required
   * for a shared domain to mean anything across series with different price
   * levels.
   */
  normalize?: boolean;
}

export const toPercentChange = (data: number[]): number[] => {
  const base = data[0];
  if (!base) return data.map(() => 0);
  return data.map((v) => ((v - base) / base) * 100);
};

const Sparkline = ({
  data,
  positive,
  width = 60,
  height = 32,
  domain,
  normalize = false,
}: SparklineProps) => {
  // Gradient ids must be unique per instance — a page renders a dozen of these,
  // and duplicate SVG ids resolve to whichever the document defines first.
  const gradientId = `spark-${useId().replace(/:/g, "")}`;

  const series = normalize ? toPercentChange(data) : data;
  const chartData = series.slice(-12).map((v, i) => ({ v, i }));

  return (
    // Colour comes from the design tokens via currentColor rather than being
    // hardcoded — these were still carrying the pre-monotone amber-era hues.
    <div style={{ width, height }} className={positive ? "text-up" : "text-down"}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.18} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={domain ?? ["dataMin", "dataMax"]} />
          <Area
            type="monotone"
            dataKey="v"
            stroke="currentColor"
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default Sparkline;
