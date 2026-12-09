import { useMemo } from "react";
import DeltaBadge from "@/components/shared/DeltaBadge";
import { BASE_LABEL, INDEX_NAME, type CollectorIndex } from "@/lib/collectorIndex";
import type { RangeKey } from "@/lib/marketMetrics";
import { isoToMs } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";
import StockChart from "./StockChart";
import { INDEX_FORMAT } from "./adapters";
import type { ChartPoint, ChartReadout } from "./types";

interface IndexStockChartProps {
  index: CollectorIndex;
  /** Large figure (landing hero) or inline in a document. */
  size?: "lg" | "md";
  height?: string | number;
  rangeOptions?: RangeKey[];
  defaultRange?: RangeKey;
  /** Test id on the headline level, for smoke tests. */
  levelTestId?: string;
  className?: string;
}

/**
 * The Borsa Collector Car Index on the shared StockChart, with the readout the
 * public pages use: name, level, change over the shown window, month and the
 * model count behind it. Marketing and methodology share this so the index
 * looks and behaves the same everywhere.
 */
const IndexStockChart = ({
  index,
  size = "lg",
  height = "h-[300px] sm:h-[360px]",
  rangeOptions,
  defaultRange = "All",
  levelTestId,
  className,
}: IndexStockChartProps) => {
  const points = useMemo<ChartPoint[]>(
    () => index.points.map((p) => ({ t: p.month, v: p.level })),
    [index],
  );
  const byMs = useMemo(() => new Map(index.points.map((p) => [isoToMs(p.month), p])), [index]);

  const header = (r: ChartReadout) => {
    const shown = (r.t != null ? byMs.get(r.t) : null) ?? index.latest;
    return (
      <div>
        <p className="section-label">{INDEX_NAME}</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span
            data-testid={levelTestId}
            className={cn(
              "font-mono font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground",
              size === "lg" ? "text-5xl sm:text-6xl lg:text-7xl" : "text-4xl",
            )}
          >
            {(r.value ?? shown.level).toFixed(2)}
          </span>
          <span className="font-mono text-base tabular-nums">
            {r.change != null && <DeltaBadge value={r.change} className="text-base" />}
            <span className="ml-2 text-xs text-muted-foreground">{r.date}</span>
          </span>
        </div>
        <p className="mt-2 font-mono text-xs tabular-nums text-muted-foreground">
          {shown.label}
          {shown.provisional && " · provisional"}
          {" · "}
          {shown.constituents} models · 100 = {BASE_LABEL}
        </p>
      </div>
    );
  };

  return (
    <StockChart
      points={points}
      format={INDEX_FORMAT}
      header={header}
      defaultRange={defaultRange}
      rangeOptions={rangeOptions}
      label={INDEX_NAME}
      height={height}
      className={className}
    />
  );
};

export default IndexStockChart;
