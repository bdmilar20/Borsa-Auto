import { useMemo, useState } from "react";
import { Pin } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT } from "@/components/charts/adapters";
import { useIndexSegments } from "@/lib/auctionsQueries";
import { usePreferences, useUpdatePreferences } from "@/lib/preferences";
import { SEGMENT_METHOD_NOTE, type SegmentIndex } from "@/lib/indexSegments";
import { RangeKey, changeOver, monthsIn, rangeLabel, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { isoToMs } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";

/**
 * The index family, as ranked rows: level, change over the window, and a trend
 * line each. Click a row to chart it under the list (the same chart as the
 * headline, in compact form, driven by the same range). The pin keeps an index
 * at the top; pins persist as the `pinnedIndexes` preference.
 *
 * Every segment here is computed in Postgres by the same method as the headline
 * index — see `collector_index_segments`. The `Market` segment is deliberately
 * absent: it *is* the headline, which has its own panel above, so repeating it
 * would put the same series on screen twice. Rows keep the order in `SEGMENTS`
 * (price tiers from the top down, then countries) rather than sorting by level,
 * so a row does not move under the cursor when the window changes.
 */
const MarketIndexes = ({ range, className }: { range: RangeKey; className?: string }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const fills = usePanelFrame() === "grid";
  const months = monthsIn(range);
  const { data: segments = [], isLoading, isError } = useIndexSegments();
  const { preferences } = usePreferences();
  const updatePreferences = useUpdatePreferences();
  const pinned = preferences.pinnedIndexes;

  const rows = useMemo(() => {
    const built = segments
      .filter((s: SegmentIndex) => s.kind !== "market")
      .map((s) => ({
        ...s,
        change: changeOver(s.levels, months),
        window: windowOf(s.levels, months),
        points: s.points.map((p) => ({ t: p.month, v: p.level })),
        provisional: new Set(s.points.filter((p) => p.provisional).map((p) => isoToMs(p.month))),
        pinned: pinned.includes(s.key),
      }));
    // Pinned first; Array.sort is stable, so SEGMENTS order holds within each group.
    return [...built].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [segments, months, pinned]);

  const selected = rows.find((r) => r.key === selectedKey) ?? rows[0];

  const togglePin = (key: string) =>
    updatePreferences.mutate({
      pinnedIndexes: pinned.includes(key) ? pinned.filter((n) => n !== key) : [...pinned, key],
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
          Loading the index family…
        </PanelMessage>
      ) : isError ? (
        <PanelMessage className="m-4 border-0">Index data is unavailable right now.</PanelMessage>
      ) : rows.length === 0 ? (
        <PanelMessage className="m-4 border-0">No segment index has published yet.</PanelMessage>
      ) : (
        <>
          <ul>
            {rows.map((idx) => {
              const active = selected?.key === idx.key;
              return (
                <li
                  key={idx.key}
                  className={cn(
                    "group flex items-stretch border-b border-border transition-colors hover:bg-surface-hover focus-within:bg-surface-hover",
                    active && "bg-surface shadow-[inset_2px_0_0_hsl(var(--foreground))]",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedKey(idx.key)}
                    className="flex min-h-[calc(var(--dash-row)+8px)] min-w-0 flex-1 items-center gap-3 py-2 pl-[var(--dash-pad)] pr-1 text-left focus-visible:outline-none"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-tight text-foreground">{idx.name}</span>
                      <span className="mt-0.5 block truncate font-mono text-[10.5px] leading-tight text-muted-foreground">
                        {idx.latest.constituents} {idx.latest.constituents === 1 ? "model" : "models"} ·{" "}
                        {idx.latest.windowSales.toLocaleString("en-US")} sales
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
                        {idx.latest.level.toFixed(2)}
                      </span>
                      <DeltaBadge value={idx.change} showArrow={false} className="block text-[11px] leading-tight" />
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={idx.pinned}
                    aria-label={idx.pinned ? `Unpin ${idx.name}` : `Pin ${idx.name} to the top`}
                    title={idx.pinned ? "Unpin" : "Pin to top"}
                    onClick={() => togglePin(idx.key)}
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
            <div className={cn("flex flex-1 flex-col bg-surface px-[var(--dash-pad)] py-3", !fills && "justify-end")}>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                {selected.name}
              </p>
              <StockChart
                points={selected.points}
                format={INDEX_FORMAT}
                range={range}
                rangeOptions={[]}
                label={selected.name}
                className={fills ? "flex min-h-0 flex-1 flex-col" : undefined}
                height={fills ? "min-h-[110px] flex-1" : "h-[150px]"}
                compact
              />
              <p className="mt-1 font-mono text-[10.5px] leading-snug text-muted-foreground">
                {selected.basis} {SEGMENT_METHOD_NOTE}.
              </p>
            </div>
          )}
        </>
      )}
    </Panel>
  );
};

export default MarketIndexes;
