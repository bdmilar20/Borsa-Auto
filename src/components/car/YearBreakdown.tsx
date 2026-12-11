import { MIN_YEAR_SALES, type YearRow } from "@/lib/comparables";
import { formatUsd, formatUsdCompact } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

/**
 * Sold results by model year: how many traded, the median, and the middle half
 * of prices drawn on one shared scale, so a premium year stands out as a band
 * sitting further right. Classic.com's market pages carry the same "model
 * year" view and caution on thin samples; years under `MIN_YEAR_SALES` sales
 * are dimmed and their median is left out of the comparison.
 */
const YearBreakdown = ({ rows }: { rows: YearRow[] }) => {
  const solid = rows.filter((r) => r.count >= MIN_YEAR_SALES);
  const lo = Math.min(...solid.map((r) => r.p25));
  const hi = Math.max(...solid.map((r) => r.p75));
  const span = hi - lo || 1;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / span) * 100))}%`;

  return (
    <div className="relative overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <caption className="sr-only">Sold results by model year, with the median and middle half of prices</caption>
        <thead>
          <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            <th scope="col" className="h-10 px-3 text-left font-medium">Year</th>
            <th scope="col" className="h-10 px-3 text-right font-medium">Sold</th>
            <th scope="col" className="h-10 px-3 text-right font-medium">Median</th>
            <th scope="col" className="h-10 w-[45%] px-3 text-left font-medium">
              <span className="flex justify-between">
                <span>Middle half of prices</span>
                <span className="font-mono normal-case tracking-normal">
                  {formatUsdCompact(lo)}–{formatUsdCompact(hi)}
                </span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const thin = r.count < MIN_YEAR_SALES;
            return (
              <tr key={r.year} className={cn("border-b border-border last:border-0", thin && "text-muted-foreground")}>
                <td className="px-3 py-2 tabular-nums">{r.year}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.count}</td>
                <td className={cn("px-3 py-2 text-right tabular-nums", !thin && "font-medium text-foreground")}>
                  {thin ? <span title={`Fewer than ${MIN_YEAR_SALES} sales`}>—</span> : formatUsd(r.median)}
                </td>
                <td className="px-3 py-2">
                  {thin ? (
                    <span className="font-mono text-[11px]">too few sales</span>
                  ) : (
                    <div
                      className="relative h-3"
                      aria-label={`${formatUsd(r.p25)} to ${formatUsd(r.p75)}, median ${formatUsd(r.median)}`}
                      role="img"
                    >
                      <div className="absolute top-1/2 h-px w-full -translate-y-1/2 bg-border" />
                      <div
                        className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-sm bg-foreground/30"
                        style={{ left: pos(r.p25), width: `calc(${pos(r.p75)} - ${pos(r.p25)})` }}
                      />
                      <div
                        className="absolute top-0 h-3 w-[2px] -translate-x-1/2 bg-foreground"
                        style={{ left: pos(r.median) }}
                      />
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default YearBreakdown;
