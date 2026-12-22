import { useId } from "react";
import { AreaChart, Area, YAxis, ResponsiveContainer } from "recharts";

interface SparklineProps {
  data: number[];
  positive: boolean | null;
  width?: number | string;
  height?: number;
  domain?: [number, number];
}

const Sparkline = ({ data, positive, width = 60, height = 32, domain }: SparklineProps) => {
  const gradientId = `spark-${useId().replace(/:/g, "")}`;
  const chartData = data.map((v, i) => ({ v, i }));

  return (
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
