import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import SectionLabel from "@/components/shared/SectionLabel";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { INDEX_MIN_SALES_12M, buildMarketIndexes } from "@/lib/marketIndexes";
import { RangeKey, changeOver, monthsIn, rangeLabel, windowOf } from "@/lib/marketMetrics";

/** Cards across the top; any further segments go in the expandable table. */
const CARD_COUNT = 4;

/**
 * "Recovering" is a real state and worth naming: up over the selected window
 * while still down over three years. Derived rather than hardcoded, so it can
 * stop being true.
 */
function trendLabel(change: number, threeYear: number): string {
  if (change > 1 && threeYear < 0) return "Recovering";
  if (change > 1) return "Rising";
  if (change < -1) return "Declining";
  return "Flat";
}

const MarketIndexes = ({ range }: { range: RangeKey }) => {
  const [expanded, setExpanded] = useState(false);
  const months = monthsIn(range);
  const { data: models = [], isLoading, isError } = useMarketModels();

  // Borsa Auto's own indexes, built from auction results (see marketIndexes.ts).
  // Never display a third party's index name or values here without a licence.
  const all = useMemo(
    () =>
      buildMarketIndexes(models).map((idx) => {
        const change = changeOver(idx.series, months);
        return {
          ...idx,
          change,
          level: idx.series[idx.series.length - 1],
          window: windowOf(idx.series, months),
          label: trendLabel(change, changeOver(idx.series, 36)),
          summary: `${idx.models} ${idx.models === 1 ? "model" : "models"} · ${idx.sales12m.toLocaleString("en-US")} sales in the last 12 months`,
        };
      }),
    [models, months],
  );
  const cards = all.slice(0, CARD_COUNT);
  const more = all.slice(CARD_COUNT);

  return (
    <section aria-labelledby="indexes-heading" className="mt-10">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="indexes-heading">MARKET INDEXES</SectionLabel>
        <p className="text-[11px] text-muted-foreground">Change over {rangeLabel(range)}</p>
      </div>

      {isLoading ? (
        <PanelMessage busy>Loading market data…</PanelMessage>
      ) : isError ? (
        <PanelMessage>Market data is unavailable right now.</PanelMessage>
      ) : cards.length === 0 ? (
        <PanelMessage>
          Indexes need models with five years of sales history and{" "}
          {INDEX_MIN_SALES_12M}+ sales in the last year. None qualify yet.
        </PanelMessage>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((idx) => (
            <div
              key={idx.name}
              className="flex flex-col rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-border-hover"
            >
              <p className="mb-1 text-[13px] text-muted-foreground">{idx.name}</p>
              <div className="flex items-baseline gap-2.5">
                {/* One index level, one delta — this card used to headline "58.28"
                    on one tile and "+2%" on the next, mixing a level with a change. */}
                <p className="text-2xl font-semibold tabular-nums text-foreground">
                  {idx.level.toFixed(2)}
                </p>
                <DeltaBadge value={idx.change} className="text-xs" />
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{idx.label}</p>

              {/* `flex-1` pushes the chart to the bottom of every card so the row
                  stays aligned, and the summary is no longer line-clamped — the
                  truncation ellipsis read as unfinished rather than concise. */}
              <p className="mt-2 flex-1 text-[11px] leading-relaxed text-muted-foreground">
                {idx.summary}
              </p>
              <div className="mt-4">
                <Sparkline data={idx.window} positive={idx.change >= 0} width="100%" height={44} />
              </div>
            </div>
          ))}
        </div>
      )}

      {more.length > 0 && (
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="mt-4 flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
        >
          {expanded ? "Hide indexes" : "Show all indexes"}{" "}
          <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}

      {expanded && more.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {[
                  ["Index", "left"],
                  ["Level", "right"],
                  [`Change ${range}`, "right"],
                  ["Coverage", "left"],
                ].map(([label, align]) => (
                  <th
                    key={label}
                    scope="col"
                    className={`h-9 px-4 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground ${
                      align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {more.map((idx) => (
                <tr key={idx.name} className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover">
                  <td className="px-4 py-3 text-foreground">{idx.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-foreground">{idx.level.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right">
                    <DeltaBadge value={idx.change} className="text-[13px]" />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{idx.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-[11px] text-muted-foreground/60">
        Each index starts at 100 five years ago: the sales-weighted average price
        change of models with a full five-year history and {INDEX_MIN_SALES_12M}+
        sales in the last year, from Bring a Trailer results.
      </p>
    </section>
  );
};

export default MarketIndexes;
