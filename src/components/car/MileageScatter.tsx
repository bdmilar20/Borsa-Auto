import { useMemo } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { quantile, type AuctionSale } from "@/lib/marketModel";
import { hasPlausibleMileage, mileageBands, type MileageBand } from "@/lib/comparables";
import { logTicks, niceTicks } from "@/components/charts/niceTicks";
import { formatUsd, formatUsdCompact } from "@/lib/marketMetrics";

interface Point {
  x: number;
  y: number;
  sale: AuctionSale;
}

const formatMiles = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));

const axisTick = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };

/** Bid-to results: an open diamond, the same mark the price chart uses for them. */
const Diamond = ({ cx, cy }: { cx?: number; cy?: number }) =>
  cx == null || cy == null ? null : (
    <path
      d={`M${cx} ${cy - 3.5}L${cx + 3.5} ${cy}L${cx} ${cy + 3.5}L${cx - 3.5} ${cy}Z`}
      fill="none"
      stroke="hsl(var(--muted-foreground))"
      strokeWidth={1.1}
    />
  );

const SaleTooltip = ({ active, payload }: { active?: boolean; payload?: { payload?: Point | MileageBand }[] }) => {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const surface = "rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg shadow-black/40";
  if ("sale" in p) {
    const s = p.sale;
    return (
      <div className={surface}>
        <p className="max-w-[240px] truncate text-foreground">{s.title ?? s.year}</p>
        <p className="mt-0.5 tabular-nums text-muted-foreground">
          {s.outcome === "sold" ? "Sold" : "Bid to"} {formatUsd(s.soldPrice)} · {(s.mileage as number).toLocaleString("en-US")} mi
        </p>
        <p className="tabular-nums text-muted-foreground">{s.soldDate}</p>
      </div>
    );
  }
  return (
    <div className={surface}>
      <p className="text-foreground">Median {formatUsd(p.median)}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {p.from.toLocaleString("en-US")}–{p.to.toLocaleString("en-US")} mi · {p.count} sales
      </p>
    </div>
  );
};

/**
 * Price against mileage for the model's recent results, price on a log scale so
 * a 10% gap reads the same at $30k as at $300k. Each dot is a sale (open
 * diamonds: bid to, reserve not met); the line joins the median sold price of
 * five equal-count mileage bands. BaT mileage is the seller's figure, often
 * "shows" rather than verified, which Classic.com flags on its own mileage
 * chart, so this is a broad trend and the caption says so.
 */
const MileageScatter = ({ sales }: { sales: AuctionSale[] }) => {
  const { sold, bids, bands, xTicks, yTicks, withMileage, offChart } = useMemo(() => {
    const withMileage = sales.filter(hasPlausibleMileage);
    const miles = withMileage.map((s) => s.mileage as number);
    // A handful of very high-mileage cars would squeeze everything else into the
    // left of the plot, so the axis stops at the 98th percentile and says how
    // many results it leaves out. The median bands still use every sale.
    const xTicks = niceTicks(0, Math.max(quantile(miles, 0.98) ?? 0, 1000), 6);
    const xMax = xTicks[xTicks.length - 1];
    const plotted = withMileage.filter((s) => (s.mileage as number) <= xMax);
    const toPoint = (s: AuctionSale): Point => ({ x: s.mileage as number, y: s.soldPrice, sale: s });
    const prices = plotted.map((s) => s.soldPrice);
    return {
      withMileage,
      offChart: withMileage.length - plotted.length,
      sold: plotted.filter((s) => s.outcome === "sold").map(toPoint),
      bids: plotted.filter((s) => s.outcome === "bid_to").map(toPoint),
      bands: mileageBands(sales).filter((b) => b.mid <= xMax),
      xTicks,
      yTicks: logTicks(Math.min(...prices), Math.max(...prices)),
    };
  }, [sales]);

  if (withMileage.length < 10) {
    return (
      <p className="text-sm text-muted-foreground">
        Too few recent results list a mileage to plot price against it.
      </p>
    );
  }

  const cheapest = bands[0];
  const dearest = bands[bands.length - 1];
  const summary =
    bands.length > 1
      ? `Median ${formatUsd(cheapest.median)} under ${formatMiles(cheapest.to)} miles, ${formatUsd(dearest.median)} above ${formatMiles(dearest.from)} miles.`
      : "";

  return (
    <figure>
      <div
        className="h-[300px]"
        role="img"
        aria-label={`Price against mileage for ${withMileage.length} recent results. ${summary}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.7} />
            <XAxis
              type="number"
              dataKey="x"
              domain={[xTicks[0], xTicks[xTicks.length - 1]]}
              ticks={xTicks}
              tickFormatter={(v: number) => `${formatMiles(v)} mi`}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              type="number"
              dataKey="y"
              scale="log"
              domain={[yTicks[0], yTicks[yTicks.length - 1]]}
              ticks={yTicks}
              allowDataOverflow
              tickFormatter={formatUsdCompact}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              orientation="right"
              width={52}
            />
            <Tooltip content={<SaleTooltip />} cursor={false} isAnimationActive={false} />
            <Scatter
              name="Sold"
              data={sold}
              fill="hsl(var(--foreground))"
              fillOpacity={0.45}
              shape="circle"
              isAnimationActive={false}
            />
            {bids.length > 0 && <Scatter name="Bid to" data={bids} shape={<Diamond />} isAnimationActive={false} />}
            {bands.length > 1 && (
              <Scatter
                name="Median by mileage"
                data={bands.map((b) => ({ ...b, x: b.mid, y: b.median }))}
                line={{ stroke: "hsl(var(--highlight))", strokeWidth: 1.75 }}
                fill="hsl(var(--highlight))"
                shape="square"
                isAnimationActive={false}
              />
            )}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="3.5" fill="currentColor" opacity="0.6" /></svg>
          Sold
        </span>
        {bids.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <svg width="10" height="10" aria-hidden><path d="M5 1L9 5L5 9L1 5Z" fill="none" stroke="currentColor" strokeWidth="1.1" /></svg>
            Bid to, reserve not met
          </span>
        )}
        {bands.length > 1 && (
          <span className="inline-flex items-center gap-1.5 text-highlight">
            <svg width="14" height="10" aria-hidden><path d="M1 5H13" stroke="currentColor" strokeWidth="1.75" /></svg>
            Median by mileage band
          </span>
        )}
        <span>Log price scale · last two years · mileage as listed by the seller</span>
        {offChart > 0 && (
          <span>
            {offChart} above {formatMiles(xTicks[xTicks.length - 1])} mi not shown
          </span>
        )}
      </figcaption>
      {summary && <p className="mt-3 text-sm text-muted-foreground">{summary}</p>}
    </figure>
  );
};

export default MileageScatter;
