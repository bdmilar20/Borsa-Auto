import { useId } from "react";
import { AreaChart, Area, YAxis, ResponsiveContainer } from "recharts";

interface SparklineProps {
  /**
   * The exact points to draw. Windowing is the caller's job — this used to
   * slice its own trailing 12 months, which silently ignored whatever range the
   * page had selected.
   */
  data: number[];
  /** Direction of the quoted change; null when none is quoted, drawn neutral (ADR 0008). */
  positive: boolean | null;
  width?: number | string;
  height?: number;
  /**
   * Shared y-domain, in the same units as the plotted series. Pass this whenever
   * several sparklines sit in a column and are meant to be compared — without
   * it Recharts auto-fits each chart to its own range, so a 1% move and a 40%
   * move draw the identical full-height swoop.
   */
  domain?: [number, number];
}

const Sparkline = ({ data, positive, width = 60, height = 32, domain }: SparklineProps) => {
  // Gradient ids must be unique per instance — a page renders a dozen of these,
  // and duplicate SVG ids resolve to whichever the document defines first.
  const gradientId = `spark-${useId().replace(/:/g, "")}`;
  const chartData = data.map((v, i) => ({ v, i }));

  return (
    // Colour comes from the design tokens via currentColor rather than being
    // hardcoded — these were still carrying the pre-monotone amber-era hues.
    // Decorative: every sparkline sits beside the figures it draws, so screen
    // readers skip it rather than announce an unlabelled graphic.
    <div style={{ width, height }} className={positive === null ? "text-muted-foreground" : positive ? "text-up" : "text-down"} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 1, right: 0, bottom: 1, left: 0 }} accessibilityLayer={false}>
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
