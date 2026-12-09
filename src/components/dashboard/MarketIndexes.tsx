import { useMemo, useState } from "react";
import { Pin } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT } from "@/components/charts/adapters";
import { useMarketModels } from "@/lib/auctionsQueries";
import { usePreferences, useUpdatePreferences } from "@/lib/preferences";
import { INDEX_MIN_SALES_12M, buildMarketIndexes } from "@/lib/marketIndexes";
import { RangeKey, changeOver, monthsIn, rangeLabel, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { monthLabelToIso } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";

/**
 * Segment indexes as ranked rows: level, change over the window, and a trend
 * line each. Click a row to chart it under the list (the same chart as the
 * headline, in compact form, driven by the same range). The pin on each row keeps
 * an index at the top of the list; pins persist as the `pinnedIndexes` preference.
 */
const MarketIndexes = ({ range, className }: { range: RangeKey; className?: string }) => {
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const months = monthsIn(range);
  const { data: models = [], isLoading, isError } = useMarketModels();
  const { preferences } = usePreferences();
  const updatePreferences = useUpdatePreferences();
  const pinned = preferences.pinnedIndexes;

  // Borsa Auto's own indexes, built from auction results (see marketIndexes.ts).
  // Never display a third party's index name or values here without a licence.
  const rows = useMemo(() => {
    const built = buildMarketIndexes(models).map((idx) => {
      const window = windowOf(idx.series, months);
      return {
        ...idx,
        window,
        change: changeOver(idx.series, months),
        level: idx.series[idx.series.length - 1],
        points: idx.series.map((v, i) => ({ t: monthLabelToIso(idx.labels[i]), v })),
        pinned: pinned.includes(idx.name),
      };
    });
    // Pinned first; Array.sort is stable, so the sales ranking holds within each group.
    return [...built].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [models, months, pinned]);

  const selected = rows.find((r) => r.name === selectedName) ?? rows[0];

  const togglePin = (name: string) =>
    updatePreferences.mutate({
      pinnedIndexes: pinned.includes(name) ? pinned.filter((n) => n !== name) : [...pinned, name],
    });

  return (
    <Panel
      id="indexes-heading"
      title="MARKET INDEXES"
      meta={`Change over ${rangeLabel(range)}`}
      className={className}
      bodyClassName="flex flex-col"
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
        <>
          <ul>
            {rows.map((idx) => {
              const active = selected?.name === idx.name;
              return (
                <li
                  key={idx.name}
                  className={cn(
                    "group flex items-stretch border-b border-border transition-colors hover:bg-surface-hover focus-within:bg-surface-hover",
                    active && "bg-surface shadow-[inset_2px_0_0_hsl(var(--foreground))]",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedName(idx.name)}
                    className="flex min-h-[calc(var(--dash-row)+8px)] min-w-0 flex-1 items-center gap-3 py-2 pl-[var(--dash-pad)] pr-1 text-left focus-visible:outline-none"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-tight text-foreground">{idx.name}</span>
                      <span className="mt-0.5 block truncate font-mono text-[10.5px] leading-tight text-muted-foreground">
                        {idx.models} {idx.models === 1 ? "model" : "models"} · {idx.sales12m.toLocaleString("en-US")}{" "}
                        sales 12 mo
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
                  <button
                    type="button"
                    aria-pressed={idx.pinned}
                    aria-label={idx.pinned ? `Unpin ${idx.name}` : `Pin ${idx.name} to the top`}
                    title={idx.pinned ? "Unpin" : "Pin to top"}
                    onClick={() => togglePin(idx.name)}
                    className={cn(
                      "flex w-8 shrink-0 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                      idx.pinned
                        ? "text-foreground"
                        : "text-muted-foreground/50 hover:text-foreground focus-visible:text-foreground",
                    )}
                  >
                    <Pin className={cn("h-3.5 w-3.5", idx.pinned && "fill-current")} strokeWidth={1.5} />
                  </button>
                </li>
              );
            })}
          </ul>
          {selected && (
            <div className="flex min-h-0 flex-1 flex-col justify-end bg-surface px-[var(--dash-pad)] py-3">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                {selected.name} · since five years ago
              </p>
              <StockChart
                points={selected.points}
                format={INDEX_FORMAT}
                range={range}
                rangeOptions={[]}
                label={selected.name}
                height="h-[150px] min-[1920px]:h-[190px]"
                compact
              />
              <p className="mt-1 font-mono text-[10.5px] leading-snug text-muted-foreground">
                100 = five years ago · sales-weighted change of models with a full five-year history
              </p>
            </div>
          )}
        </>
      )}
    </Panel>
  );
};

export default MarketIndexes;
