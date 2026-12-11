import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import { cn } from "@/lib/utils";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT } from "@/components/charts/adapters";
import type { ChartPoint, ChartReadout } from "@/components/charts/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, INDEX_PARAMS } from "@/lib/collectorIndex";
import { RangeKey } from "@/lib/marketMetrics";
import { isoToMs } from "@/lib/timeAxis";

/**
 * The (i) next to the title: three lines on how the number is made, then the
 * full page. Quotes `INDEX_PARAMS` so it cannot drift from the methodology.
 */
const IndexInfo = () => (
  <Popover>
    <PopoverTrigger
      aria-label="How the index works"
      className="inline-flex h-5 w-5 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
    </PopoverTrigger>
    <PopoverContent align="start" className="w-80 rounded-none border-border bg-popover p-4">
      <ul className="space-y-2 text-[12px] leading-relaxed text-muted-foreground">
        <li>
          Each model is priced as the rolling {INDEX_PARAMS.windowMonths}-month median USD hammer price, and only
          counts with {INDEX_PARAMS.minWindowSales}+ sales in that window.
        </li>
        <li>
          Models are weighted by their trailing {INDEX_PARAMS.weightMonths}-month sales and chained into one level;{" "}
          {INDEX_PARAMS.baseLevel} = {BASE_LABEL}.
        </li>
        <li>
          A month needs {INDEX_PARAMS.minConstituents}+ models to publish. The current month is provisional until it
          closes.
        </li>
      </ul>
      <Link
        to="/methodology"
        className="mt-3 inline-block font-mono text-[11px] uppercase tracking-[0.1em] text-foreground underline-offset-4 hover:underline"
      >
        How the index works
      </Link>
    </PopoverContent>
  </Popover>
);

/**
 * The dashboard's hero: the Borsa Collector Car Index.
 *
 * The chart owns the readout: the level and change beside it are the hovered
 * point and its distance from the window's first point, so the number above the
 * chart is always consistent with what is drawn. Its range buttons are the one
 * range selector for the whole dashboard.
 *
 * On the grid the panel is a flex column and the chart takes whatever height
 * the readout, footnote and stat strip leave, so a taller panel is a taller
 * chart and never empty space. In the one-column flow it has a fixed height.
 */
const HeadlineIndex = ({
  range,
  onRangeChange,
  className,
}: {
  range: RangeKey;
  onRangeChange?: (next: RangeKey) => void;
  className?: string;
}) => {
  const { data: index, isLoading, isError } = useCollectorIndex();
  const fills = usePanelFrame() === "grid";

  const points = useMemo<ChartPoint[]>(
    () => (index ? index.points.map((p) => ({ t: p.month, v: p.level })) : []),
    [index],
  );
  const provisional = useMemo(
    () => new Set(index?.points.filter((p) => p.provisional).map((p) => isoToMs(p.month))),
    [index],
  );

  const title = INDEX_NAME.toUpperCase();
  const meta = `Bring a Trailer sold results · ${INDEX_PARAMS.baseLevel} = ${BASE_LABEL}`;

  if (isLoading || isError || !index || points.length < 2) {
    return (
      <Panel
        id="headline-index-heading"
        title={title}
        meta={meta}
        titleAdornment={<IndexInfo />}
        // In the one-column layout nothing sizes the panel but its content, so
        // the loading state holds the loaded panel's height (measured at 412px
        // and 768px wide) and the panels below do not jump when the chart lands.
        className={cn(!fills && isLoading && "h-[627px] sm:h-[576px]", className)}
      >
        <PanelMessage busy={isLoading} className="m-4 flex h-[240px] items-center justify-center border-0">
          {isLoading
            ? "Loading the index…"
            : isError
              ? "The index is unavailable right now."
              : "The index needs at least two months of data."}
        </PanelMessage>
      </Panel>
    );
  }

  const latest = index.latest;

  const header = (r: ChartReadout) => (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div className="flex items-baseline gap-3">
        <p className="hero-number-lg tabular-nums leading-none" data-testid="headline-index-level">
          {(r.value ?? latest.level).toFixed(2)}
        </p>
        {r.change != null && <DeltaBadge value={r.change} className="font-mono text-lg" />}
      </div>
      <span className="font-mono text-xs text-muted-foreground">
        {r.date}
        {r.t != null && provisional.has(r.t) && " (provisional)"}
      </span>
    </div>
  );

  return (
    <Panel
      id="headline-index-heading"
      title={title}
      meta={meta}
      titleAdornment={<IndexInfo />}
      className={className}
      bodyClassName="flex flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col px-[var(--dash-pad)] pb-3 pt-[var(--dash-pad)]">
        <StockChart
          points={points}
          format={INDEX_FORMAT}
          range={range}
          onRangeChange={onRangeChange}
          header={header}
          label="Borsa Collector Car Index"
          className={fills ? "flex min-h-0 flex-1 flex-col" : undefined}
          height={fills ? "min-h-[160px] flex-1" : "h-[260px] sm:h-[320px]"}
        />
        <p className="mt-2 shrink-0 font-mono text-[11px] text-muted-foreground">
          {latest.label}: {latest.constituents} models priced from {latest.windowSales.toLocaleString("en-US")} sales
          {latest.provisional && " · provisional, month in progress"}
        </p>
      </div>
      <div className="shrink-0">
        <MarketSnapshot />
      </div>
    </Panel>
  );
};

export default HeadlineIndex;
