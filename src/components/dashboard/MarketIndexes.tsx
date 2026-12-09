import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT } from "@/components/charts/adapters";
import { useMarketModels } from "@/lib/auctionsQueries";
import { INDEX_MIN_SALES_12M, buildMarketIndexes } from "@/lib/marketIndexes";
import { RangeKey, changeOver, monthsIn, rangeLabel, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { monthLabelToIso } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";

/**
 * Segment indexes as ranked rows: level, change over the window, and a trend
 * line each. Click a row to open its full chart in place (the same chart as the
 * headline, driven by the same range); click again to fold it away.
 */
const MarketIndexes = ({ range, className }: { range: RangeKey; className?: string }) => {
  const [openName, setOpenName] = useState<string | null>(null);
  const months = monthsIn(range);
  const { data: models = [], isLoading, isError } = useMarketModels();

  // Borsa Auto's own indexes, built from auction results (see marketIndexes.ts).
  // Never display a third party's index name or values here without a licence.
  const rows = useMemo(
    () =>
      buildMarketIndexes(models).map((idx) => {
        const window = windowOf(idx.series, months);
        return {
          ...idx,
          window,
          change: changeOver(idx.series, months),
          level: idx.series[idx.series.length - 1],
          points: idx.series.map((v, i) => ({ t: monthLabelToIso(idx.labels[i]), v })),
        };
      }),
    [models, months],
  );

  return (
    <Panel
      id="indexes-heading"
      title="MARKET INDEXES"
      meta={`Change over ${rangeLabel(range)}`}
      className={className}
    >
      {isLoading ? (
        <PanelMessage busy className="m-4 border-0">
          Loading market data…
        </PanelMessage>
      ) : isError ? (
        <PanelMessage className="m-4 border-0">Market data is unavailable right now.</PanelMessage>
      ) : rows.length === 0 ? (
        <PanelMessage className="m-4 border-0">
          Indexes need models with five years of sales history and {INDEX_MIN_SALES_12M}+ sales in the last year. None
          qualify yet.
        </PanelMessage>
      ) : (
        <ul>
          {rows.map((idx) => {
            const open = openName === idx.name;
            const panelId = `index-chart-${idx.name.replace(/\W+/g, "-").toLowerCase()}`;
            return (
              <li key={idx.name} className="border-b border-border last:border-0">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpenName(open ? null : idx.name)}
                  className="group flex min-h-[calc(var(--dash-row)+8px)] w-full items-center gap-3 py-2 pl-[calc(var(--dash-pad)-4px)] pr-[var(--dash-pad)] text-left transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
                >
                  <ChevronRight
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                      open && "rotate-90 text-foreground",
                    )}
                    strokeWidth={1.5}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] leading-tight text-foreground">{idx.name}</span>
                    <span className="mt-0.5 block truncate font-mono text-[10.5px] leading-tight text-muted-foreground">
                      {idx.models} {idx.models === 1 ? "model" : "models"} · {idx.sales12m.toLocaleString("en-US")} sales
                      12 mo
                    </span>
                  </span>
                  <Sparkline
                    data={toPercentChange(idx.window)}
                    positive={idx.change >= 0}
                    width={64}
                    height={24}
                  />
                  <span className="w-[68px] shrink-0 text-right font-mono tabular-nums">
                    <span className="block text-[13px] font-medium leading-tight text-foreground">
                      {idx.level.toFixed(2)}
                    </span>
                    <DeltaBadge value={idx.change} showArrow={false} className="block text-[11px] leading-tight" />
                  </span>
                </button>
                {open && (
                  <div id={panelId} className="border-t border-border bg-surface px-[var(--dash-pad)] py-3">
                    <StockChart
                      points={idx.points}
                      format={INDEX_FORMAT}
                      range={range}
                      rangeOptions={[]}
                      label={idx.name}
                      height="h-[220px]"
                    />
                    <p className="mt-1 font-mono text-[10.5px] text-muted-foreground">
                      100 = five years ago · sales-weighted price change of models with a full five-year history
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};

export default MarketIndexes;
