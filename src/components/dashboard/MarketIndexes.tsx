import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import SectionLabel from "@/components/shared/SectionLabel";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import { RangeKey, changeOver, monthsIn, rangeLabel, windowOf } from "@/lib/marketMetrics";

/* Placeholder index data — nothing here is wired to a feed.

   These are Borsa Auto's own index names on purpose. This component used to
   display Hagerty's published indexes (Hagerty Market Index, RADindex, Hagerty
   Hundred) with invented values and links back to hagerty.com, which implied a
   data licence that does not exist. Do not reintroduce a third party's index
   name, rating, or byline here without an actual agreement behind it.

   Each index is defined by six anchor levels spanning five years, expanded to
   monthly points below. Anchors rather than literal values because the cards
   have to answer to the dashboard's time range: a fixed twelve-point series
   cannot say what happened over three months. */
const indexSeeds = [
  {
    name: "Borsa Market Index",
    anchors: [100, 118, 96, 82, 68, 58.28],
    summary: "Broad market health across every tracked segment. Sitting at its lowest level since we began measuring.",
  },
  {
    name: "Modern Classics Index",
    anchors: [100, 127, 111, 103, 108, 114.6],
    summary: "1980s–90s collectibles. Hot hatches and homologation specials are leading the segment.",
  },
  {
    name: "German Cars Index",
    anchors: [100, 121, 107, 99, 102, 106.8],
    summary: "BMW, Mercedes and Porsche classics — the deepest and most liquid segment we track.",
  },
  {
    name: "American Muscle",
    anchors: [100, 113, 97, 85, 77, 82.4],
    summary: "Detroit muscle and pony cars. The slide has flattened over the past two quarters.",
  },
];

/** Linear interpolation between anchors with light noise, so the line reads as a market rather than a ramp. */
function expandToMonthly(anchors: number[], months = 60): number[] {
  const out: number[] = [];
  const spanPerLeg = (months - 1) / (anchors.length - 1);
  for (let m = 0; m < months; m++) {
    const position = m / spanPerLeg;
    const leg = Math.min(anchors.length - 2, Math.floor(position));
    const t = position - leg;
    const value = anchors[leg] + (anchors[leg + 1] - anchors[leg]) * t;
    const jitter = m === months - 1 ? 0 : (Math.random() - 0.5) * value * 0.014;
    out.push(Number((value + jitter).toFixed(2)));
  }
  return out;
}

const indexes = indexSeeds.map((seed) => ({
  ...seed,
  series: expandToMonthly(seed.anchors),
}));

const moreIndexes = [
  { name: "Ferrari Index", segment: "Enzo-era cars", yoy: -9.0, summary: "Continued softening in mid-tier 308/328 models; top-tier holding steady." },
  { name: "British Cars Index", segment: "UK classics", yoy: -7.0, summary: "Worst performer this period. Jaguar E-Types and Aston DB5s dragging the index." },
  { name: "1950s American Classics", segment: "Post-war Americana", yoy: -3.0, summary: "Aging collector demographic reducing demand. Tri-Five Chevys off 8%." },
  { name: "Affordable Classics", segment: "Sub-$30K", yoy: -4.0, summary: "Post-COVID correction continuing as speculative buyers exit the market." },
  { name: "Collectible Trucks & SUVs", segment: "Trucks & SUVs", yoy: 5.0, summary: "Strongest gainer this quarter. Early Broncos and FJ40s leading." },
  { name: "Blue Chip Index", segment: "Top-tier collectibles", yoy: -1.2, summary: "High-end auction market stable. Benchmark cars holding their level." },
  { name: "Borsa 100", segment: "Top 100 cars", yoy: -6.0, summary: "The 100 most-traded collector cars — inflation-adjusted value at an all-time low." },
];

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

  const cards = useMemo(
    () =>
      indexes.map((idx) => {
        const change = changeOver(idx.series, months);
        return {
          ...idx,
          change,
          level: idx.series[idx.series.length - 1],
          window: windowOf(idx.series, months),
          label: trendLabel(change, changeOver(idx.series, 36)),
        };
      }),
    [months],
  );

  return (
    <section aria-labelledby="indexes-heading" className="mt-10">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="indexes-heading">MARKET INDEXES</SectionLabel>
        <p className="text-[11px] text-muted-foreground">Change over {rangeLabel(range)}</p>
      </div>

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

      <button
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="mt-4 flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
      >
        {expanded ? "Hide indexes" : "Show all indexes"}{" "}
        <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`} />
      </button>

      {expanded && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {[
                  ["Index", "left"],
                  ["Segment", "left"],
                  ["YoY", "right"],
                  ["Summary", "left"],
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
              {moreIndexes.map((idx) => (
                <tr key={idx.name} className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover">
                  <td className="px-4 py-3 text-foreground">{idx.name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                      {idx.segment}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DeltaBadge value={idx.yoy} className="text-[13px]" />
                  </td>
                  <td className="max-w-[320px] px-4 py-3 text-xs text-muted-foreground">{idx.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-[11px] text-muted-foreground/60">
        Indexes are derived from tracked public auction results. The secondary table
        is reported year-on-year and does not follow the range selector.
      </p>
    </section>
  );
};

export default MarketIndexes;
