import { useParams, Link, useNavigate } from "react-router-dom";
import { useState, useMemo } from "react";
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import RangeChips from "@/components/shared/RangeChips";
import WatchStar from "@/components/shared/WatchStar";
import { PercentSeriesTooltip, SeriesTooltip } from "@/components/shared/ChartTooltip";
import { cars, brandMeta, monthLabels60 } from "@/data/mockData";
import { seriesStyle, seriesSwatch } from "@/lib/seriesPalette";
import {
  RangeKey,
  changeOver,
  formatUsd,
  formatUsdCompact,
  monthsIn,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

type SortKey = "performance" | "price" | "volume";

const BrandPage = () => {
  const { make } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>("5Y");
  const [sortKey, setSortKey] = useState<SortKey>("performance");
  /**
   * Dollars or percent change.
   *
   * In dollars a $118k 911 and a $39k 944 sit in separate halves of the frame
   * and neither shape is legible; indexed, they can actually be compared. Both
   * are the right answer to different questions, so it is a toggle rather than
   * a decision made on the reader's behalf.
   */
  const [mode, setMode] = useState<"price" | "indexed">("price");
  const months = monthsIn(range);

  const decodedMake = decodeURIComponent(make || "");

  const brandCars = useMemo(
    () => cars.filter(c => c.make.toLowerCase() === decodedMake.toLowerCase()),
    [decodedMake]
  );

  const meta = brandMeta.find(b => b.make.toLowerCase() === decodedMake.toLowerCase());

  const chartData = useMemo(() => {
    const labels = windowOf(monthLabels60, months);
    const series = brandCars.map((c) => {
      const raw = windowOf(c.priceHistory, months);
      return mode === "indexed" ? toPercentChange(raw) : raw;
    });
    return labels.map((label, i) => {
      const point: Record<string, string | number> = { label };
      brandCars.forEach((c, ci) => {
        point[c.model] = Number((series[ci][i] ?? 0).toFixed(2));
      });
      return point;
    });
  }, [brandCars, months, mode]);

  // Every figure on the page answers to the range selector, so a model ranked
  // "best performer" over five years is not silently ranked on six months.
  const changeFor = (id: string, history: number[]) => changeOver(history, months);

  const sortedCars = useMemo(() => {
    const sorted = [...brandCars];
    if (sortKey === "performance")
      sorted.sort((a, b) => changeOver(b.priceHistory, months) - changeOver(a.priceHistory, months));
    else if (sortKey === "price") sorted.sort((a, b) => b.avgPrice - a.avgPrice);
    else sorted.sort((a, b) => b.auctionVolume - a.auctionVolume);
    return sorted;
  }, [brandCars, sortKey, months]);

  if (brandCars.length === 0) {
    return (
      <AppLayout>
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-highlight transition-colors mb-4">
          ← Dashboard
        </Link>
        <h1 className="font-display text-[30px] leading-tight text-foreground">Brand not found</h1>
      </AppLayout>
    );
  }

  const displayMake = brandCars[0].make;
  const modelsTracked = brandCars.length;
  const avgChange =
    brandCars.reduce((s, c) => s + changeOver(c.priceHistory, months), 0) / brandCars.length;
  const bestPerformer = [...brandCars].sort(
    (a, b) => changeOver(b.priceHistory, months) - changeOver(a.priceHistory, months),
  )[0];

  const insightPanel = (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">BRAND INSIGHT</SectionLabel>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {meta?.insight || `${displayMake} continues to attract collector interest across multiple model lines.`}
        </p>
      </div>

      {meta?.notableSales && (
        <div className="rounded-xl border border-border bg-card p-5">
          <SectionLabel className="mb-3">NOTABLE SALES</SectionLabel>
          <div className="space-y-3">
            {meta.notableSales.map((sale, i) => (
              <div key={i} className="border-b border-border pb-3 last:border-0 last:pb-0">
                <p className="text-sm text-foreground font-medium">{sale.car}</p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-muted-foreground">{sale.date}</span>
                  <span className="text-sm text-foreground tabular-nums font-medium">${sale.price.toLocaleString()}</span>
                </div>
                <p className={`text-xs mt-0.5 ${sale.vsEstimate.includes("above") ? "text-up" : sale.vsEstimate.includes("below") ? "text-down" : "text-muted-foreground"}`}>
                  {sale.vsEstimate}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <AppLayout rightPanel={insightPanel}>
      <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-highlight transition-colors mb-4">
        ← Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="font-display text-[44px] leading-tight text-foreground">{displayMake}</h1>
        {meta && (
          <p className="text-sm text-muted-foreground mt-1">
            {meta.country} · Est. {meta.founded} · {meta.segment}
          </p>
        )}
        <div className="mt-4 flex items-center gap-6">
          <span className="text-sm text-muted-foreground">{modelsTracked} models</span>
          <DeltaBadge value={avgChange} prefix="" className="text-sm" />
          <span className="text-sm text-muted-foreground">
            average over {rangeLabel(range)}
          </span>
          <span className="text-sm text-muted-foreground">
            Best: <span className="text-foreground">{bestPerformer.model}</span>{" "}
            <span className="tabular-nums text-foreground">
              {changeOver(bestPerformer.priceHistory, months) >= 0 ? "+" : "−"}
              {Math.abs(changeOver(bestPerformer.priceHistory, months)).toFixed(1)}%
            </span>
          </span>
        </div>
      </div>

      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>BRAND PRICE HISTORY</SectionLabel>
          <div className="flex items-center gap-3">
            <div role="group" aria-label="Chart scale" className="flex items-center gap-0.5">
              {(
                [
                  ["price", "$"],
                  ["indexed", "%"],
                ] as ["price" | "indexed", string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={mode === key}
                  aria-label={key === "price" ? "Show prices" : "Show percent change"}
                  className={`w-7 rounded-md py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                    mode === key
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span aria-hidden className="h-4 w-px bg-border" />
            <RangeChips value={range} onChange={setRange} label="Brand chart time range" />
          </div>
        </div>
        <div className="h-[320px] rounded-xl border border-border bg-card p-4 2xl:h-[400px] min-[2200px]:h-[460px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              {/* Axis labels read from the token rather than the hardcoded
                  `hsl(240, 5%, 47%)` they used to carry — a blue-tinted grey
                  left over from the pre-monotone palette. */}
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
                // `auto` rather than Recharts' default zero baseline: anchoring a
                // $118k series to $0 wastes half the frame and flattens the shape.
                domain={["auto", "auto"]}
                tickFormatter={(v: number) =>
                  mode === "indexed" ? `${v > 0 ? "+" : ""}${Math.round(v)}%` : formatUsdCompact(v)
                }
                width={52}
              />
              <Tooltip
                content={mode === "indexed" ? <PercentSeriesTooltip /> : <SeriesTooltip />}
                cursor={{ stroke: "hsl(var(--border-hover))" }}
              />
              {/* Identity by luminance and dash pattern. These lines were
                  amber/green/blue/red/purple, which both broke the monotone
                  palette and made a red line mean "the 944" here and "a loss"
                  everywhere else in the app. */}
              {brandCars.map((c, i) => {
                const style = seriesStyle(i);
                return (
                  <Line
                    key={c.id}
                    type="monotone"
                    dataKey={c.model}
                    name={c.model}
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
        <div className="mt-3 flex flex-wrap gap-4">
          {brandCars.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2 text-xs">
              <span aria-hidden className="h-[2px] w-4 rounded-full" style={seriesSwatch(i)} />
              <span className="text-muted-foreground">{c.model}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>MODELS</SectionLabel>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>Sort by:</span>
            {(["performance", "price", "volume"] as SortKey[]).map(k => (
              <button key={k} onClick={() => setSortKey(k)} className={`px-2 py-1 rounded-md capitalize transition-colors ${sortKey === k ? "text-foreground font-medium" : "hover:text-foreground"}`}>
                {k}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 min-[1800px]:grid-cols-3 min-[2400px]:grid-cols-4">
          {sortedCars.map((c) => {
            const change = changeFor(c.id, c.priceHistory);
            return (
              <div
                key={c.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/car/${c.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    navigate(`/car/${c.id}`);
                  }
                }}
                className={`group cursor-pointer rounded-xl border border-l-[3px] border-border bg-card p-5 transition-colors duration-150 hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  change >= 0 ? "border-l-up" : "border-l-down"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-base font-medium text-foreground">{c.model}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.yearStart}–{c.yearEnd}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sparkline
                      data={toPercentChange(windowOf(c.priceHistory, months))}
                      positive={change >= 0}
                    />
                    <WatchStar carId={c.id} label={`${c.make} ${c.model}`} revealOnHover />
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <p className="text-[22px] font-semibold tabular-nums text-foreground">
                    {formatUsd(c.avgPrice)}
                  </p>
                  <DeltaBadge value={change} className="text-sm" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
};

export default BrandPage;
