import { useMemo } from "react";
import { Link } from "react-router-dom";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT } from "@/components/charts/adapters";
import type { ChartPoint, ChartReadout } from "@/components/charts/types";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, INDEX_PARAMS } from "@/lib/collectorIndex";
import { RangeKey } from "@/lib/marketMetrics";
import { isoToMs } from "@/lib/timeAxis";

/**
 * The dashboard's hero: the Borsa Collector Car Index.
 *
 * The chart owns the readout: the level and change beside it are the hovered
 * point and its distance from the window's first point, so the number above
 * the chart is always consistent with what is drawn.
 */
const HeadlineIndex = ({
  range,
  onRangeChange,
}: {
  range: RangeKey;
  onRangeChange?: (next: RangeKey) => void;
}) => {
  const { data: index, isLoading, isError } = useCollectorIndex();

  const points = useMemo<ChartPoint[]>(
    () => (index ? index.points.map((p) => ({ t: p.month, v: p.level })) : []),
    [index],
  );
  const provisional = useMemo(
    () => new Set(index?.points.filter((p) => p.provisional).map((p) => isoToMs(p.month))),
    [index],
  );

  const title = (
    <div>
      <SectionLabel id="headline-index-heading">{INDEX_NAME.toUpperCase()}</SectionLabel>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Bring a Trailer sold results · {INDEX_PARAMS.baseLevel} = {BASE_LABEL} ·{" "}
        <Link to="/methodology" className="underline-offset-2 hover:text-foreground hover:underline">
          Methodology
        </Link>
      </p>
    </div>
  );

  if (isLoading || isError || !index || points.length < 2) {
    return (
      <section aria-labelledby="headline-index-heading" className="mb-10">
        <SectionLabel id="headline-index-heading" className="mb-3">
          {INDEX_NAME.toUpperCase()}
        </SectionLabel>
        <PanelMessage busy={isLoading} className="flex h-[240px] items-center justify-center">
          {isLoading
            ? "Loading the index…"
            : isError
              ? "The index is unavailable right now."
              : "The index needs at least two months of data."}
        </PanelMessage>
      </section>
    );
  }

  const latest = index.latest;

  const header = (r: ChartReadout) => (
    <div className="flex items-start justify-between gap-6">
      {title}
      <div className="text-right">
        <p className="hero-number-lg tabular-nums" data-testid="headline-index-level">
          {(r.value ?? latest.level).toFixed(2)}
        </p>
        <div className="flex items-baseline justify-end gap-2">
          {r.change != null && <DeltaBadge value={r.change} className="text-base" />}
          <span className="font-mono text-xs text-muted-foreground">
            {r.date}
            {r.t != null && provisional.has(r.t) && " (provisional)"}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <section aria-labelledby="headline-index-heading" className="mb-10">
      <StockChart
        points={points}
        format={INDEX_FORMAT}
        range={range}
        onRangeChange={onRangeChange}
        header={header}
        label="Borsa Collector Car Index"
        height="h-[320px] 2xl:h-[420px]"
      />
      <p className="mt-3 text-[11px] text-muted-foreground">
        {latest.label}: {latest.constituents} models priced from{" "}
        {latest.windowSales.toLocaleString("en-US")} sales
        {latest.provisional && " · provisional, month in progress"}
      </p>
    </section>
  );
};

export default HeadlineIndex;
