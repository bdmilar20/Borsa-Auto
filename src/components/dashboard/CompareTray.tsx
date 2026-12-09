import { useMemo, useState } from "react";
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import RangeChips from "@/components/shared/RangeChips";
import { PercentSeriesTooltip } from "@/components/shared/ChartTooltip";
import type { MarketModel } from "@/lib/marketModel";
import { seriesStyle, seriesSwatch } from "@/lib/seriesPalette";
import {
  RangeKey,
  changeOver,
  formatUsd,
  monthsIn,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

export const MAX_COMPARE = 4;

interface CompareTrayProps {
  selected: MarketModel[];
  range: RangeKey;
  onRangeChange: (next: RangeKey) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

/**
 * Selection tray plus the overlay chart it opens.
 *
 * Comparison is the one thing this dataset supports that a listings site cannot:
 * fifteen models with five years of monthly history each. Overlaying them raw
 * would be meaningless — a $185k E-Type dwarfs a $19.8k 124 Spider — so every
 * series is rebased to percent change from the start of the window, which is
 * also why the chart's tooltip talks in percent rather than dollars.
 */
const CompareTray = ({ selected, range, onRangeChange, onRemove, onClear }: CompareTrayProps) => {
  const [open, setOpen] = useState(false);
  const months = monthsIn(range);

  const chartData = useMemo(() => {
    if (selected.length === 0) return [];
    // Every history ends on the current month, so series align from the right.
    // The longest supplies the labels; a shorter one starts partway in rather
    // than being stretched or zero-filled.
    const longest = selected.reduce((a, b) => (b.monthLabels.length > a.monthLabels.length ? b : a));
    const labels = windowOf(longest.monthLabels, months);
    const rebased = selected.map((car) => toPercentChange(windowOf(car.priceHistory, months)));
    return labels.map((label, i) => {
      const point: Record<string, string | number> = { label };
      selected.forEach((car, ci) => {
        const offset = labels.length - rebased[ci].length;
        const value = rebased[ci][i - offset];
        if (value !== undefined) point[car.id] = Number(value.toFixed(2));
      });
      return point;
    });
  }, [selected, months]);

  if (selected.length === 0) return null;

  return (
    <>
      {/* Tray. Fixed to the viewport so it stays reachable however far down the
          screener the user has scrolled. */}
      <div
        role="region"
        aria-label="Comparison selection"
        className="fixed bottom-5 left-1/2 z-40 w-[min(46rem,calc(100vw-3rem))] -translate-x-1/2 rounded-xl border border-border-hover bg-popover/95 px-3 py-2.5 shadow-2xl shadow-black/60 backdrop-blur"
      >
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {selected.map((car, i) => (
              <span
                key={car.id}
                className="inline-flex items-center gap-1.5 rounded-md bg-secondary py-1 pl-2 pr-1 text-xs text-foreground"
              >
                <span
                  aria-hidden
                  className="h-[2px] w-2.5 shrink-0 rounded-full"
                  style={seriesSwatch(i)}
                />
                {car.model}
                <button
                  type="button"
                  onClick={() => onRemove(car.id)}
                  aria-label={`Remove ${car.make} ${car.model} from comparison`}
                  className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onClear}
              className="rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              disabled={selected.length < 2}
              className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35"
            >
              {selected.length < 2 ? "Pick one more" : `Compare ${selected.length}`}
            </button>
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[62rem] border-border bg-card sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[26px] font-normal leading-tight text-foreground">
              {selected.map((c) => c.model).join(" · ")}
            </DialogTitle>
          </DialogHeader>

          <div className="mt-1 flex items-baseline justify-between">
            <p className="text-xs text-muted-foreground">
              Indexed to 0% at the start of the window — {rangeLabel(range)}
            </p>
            <RangeChips value={range} onChange={onRangeChange} label="Comparison time range" />
          </div>

          <div className="mt-3 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              {/* The right margin is for the last x-axis tick, which is centred
                  on the final point and gets clipped by the frame otherwise. */}
              <LineChart data={chartData} margin={{ top: 8, right: 28, bottom: 0, left: 0 }}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  interval={Math.max(0, Math.floor(chartData.length / 6))}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`}
                />
                {/* The zero line is the whole point of rebasing — it separates
                    the models that made money from the ones that did not. */}
                <ReferenceLine y={0} stroke="hsl(var(--border-hover))" strokeWidth={1} />
                <Tooltip content={<PercentSeriesTooltip />} cursor={{ stroke: "hsl(var(--border-hover))" }} />
                {selected.map((car, i) => {
                  const style = seriesStyle(i);
                  return (
                    <Line
                      key={car.id}
                      type="monotone"
                      dataKey={car.id}
                      name={`${car.make} ${car.model}`}
                      stroke={style.stroke}
                      strokeDasharray={style.strokeDasharray}
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5">
            <SectionLabel className="mb-2">SIDE BY SIDE</SectionLabel>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                  <th className="py-2 text-left font-medium">Model</th>
                  <th className="py-2 text-right font-medium">Avg price</th>
                  <th className="py-2 text-right font-medium">Change</th>
                  <th className="py-2 text-right font-medium">Volume</th>
                </tr>
              </thead>
              <tbody>
                {selected.map((car, i) => (
                  <tr key={car.id} className="border-b border-border last:border-0">
                    <td className="py-2.5">
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden
                          className="h-[2px] w-3.5 shrink-0 rounded-full"
                          style={seriesSwatch(i)}
                        />
                        <span className="text-foreground">
                          {car.make} {car.model}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {car.yearStart}–{car.yearEnd}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-foreground">
                      {formatUsd(car.avgPrice)}
                    </td>
                    <td className="py-2.5 text-right">
                      <DeltaBadge value={changeOver(car.priceHistory, months)} className="text-[13px]" />
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-muted-foreground">
                      {car.auctionVolume}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CompareTray;
