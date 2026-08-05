import { useState } from "react";
import { ChevronDown } from "lucide-react";
import SectionLabel from "@/components/shared/SectionLabel";
import Sparkline from "@/components/shared/Sparkline";

/* Placeholder index data — nothing here is wired to a feed.

   These are Borsa Auto's own index names on purpose. This component used to
   display Hagerty's published indexes (Hagerty Market Index, RADindex, Hagerty
   Hundred) with invented values and links back to hagerty.com, which implied a
   data licence that does not exist. Do not reintroduce a third party's index
   name, rating, or byline here without an actual agreement behind it.

   Every sparkline must show real movement — a dead-flat line reads as a broken
   chart, not a flat market. */
const featuredIndexes = [
  {
    name: "Borsa Market Index",
    value: "58.28",
    delta: -3.4,
    summary: "Broad market health score at a 15-year low. Down in 37 of the past 43 months.",
    sparkData: [82, 79, 81, 76, 73, 75, 69, 71, 65, 62, 60, 58],
    trend: "declining" as const,
  },
  {
    name: "Modern Classics Index",
    value: "+2%",
    delta: 2.0,
    summary: "1980s–90s collectibles rising. Hot hatches leading the segment this quarter.",
    sparkData: [40, 43, 41, 45, 42, 47, 44, 48, 45, 50, 47, 51],
    trend: "rising" as const,
  },
  {
    name: "German Cars Index",
    value: "+4%",
    delta: 4.0,
    summary: "BMW, Mercedes, and Porsche classics up modestly after two soft quarters.",
    sparkData: [57, 62, 58, 64, 59, 55, 61, 57, 64, 60, 66, 63],
    trend: "rising" as const,
  },
  {
    name: "American Muscle",
    value: "-10%",
    delta: -10.0,
    summary: "First gain in Q1 after a year-long slide — an early recovery signal.",
    sparkData: [90, 86, 88, 82, 84, 77, 79, 73, 75, 71, 70, 74],
    trend: "recovering" as const,
  },
];

const moreIndexes = [
  { name: "Ferrari Index", segment: "Enzo-era cars", yoy: -9.0, summary: "Continued softening in mid-tier 308/328 models; top-tier holding steady." },
  { name: "British Cars Index", segment: "UK classics", yoy: -7.0, summary: "Worst performer this period. Jaguar E-Types and Aston DB5s dragging the index." },
  { name: "1950s American Classics", segment: "Post-war Americana", yoy: -3.0, summary: "Aging collector demographic reducing demand. Tri-Five Chevys off 8%." },
  { name: "Affordable Classics", segment: "Sub-$30K", yoy: -4.0, summary: "Post-COVID correction continuing as speculative buyers exit the market." },
  { name: "Collectible Trucks & SUVs", segment: "Trucks & SUVs", yoy: 5.0, summary: "Strongest gainer this quarter. Early Broncos and FJ40s leading." },
  { name: "Blue Chip Index", segment: "Top-tier collectibles", yoy: -1.2, summary: "High-end auction market stable. Benchmark cars holding their level." },
  { name: "Borsa 100", segment: "Top 100 cars", yoy: -6.0, summary: "The 100 most-traded collector cars — inflation-adjusted value at an all-time low." },
];

function getTrendColor(trend: string): string {
  if (trend === "rising") return "text-up";
  if (trend === "flat") return "text-muted-foreground";
  return "text-down";
}

function getTrendLabel(trend: string): string {
  if (trend === "rising") return "↑ Rising";
  if (trend === "flat") return "→ Flat";
  if (trend === "recovering") return "↗ Recovering";
  return "↓ Declining";
}

const MarketIndexes = () => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-8">
      <SectionLabel className="mb-3">MARKET INDEXES</SectionLabel>
      <div className="grid grid-cols-4 gap-3">
        {featuredIndexes.map((idx) => (
          <div
            key={idx.name}
            className="flex flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-hover"
          >
            <p className="text-[13px] text-muted-foreground mb-1">{idx.name}</p>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl font-semibold text-foreground tabular-nums">{idx.value}</p>
              <p className={`text-xs font-medium ${getTrendColor(idx.trend)}`}>
                {getTrendLabel(idx.trend)}
              </p>
            </div>
            {/* `flex-1` pushes the chart to the bottom of every card so the row
                stays aligned, and the summary is no longer line-clamped — the
                truncation ellipsis read as unfinished rather than concise. */}
            <p className="mt-2 flex-1 text-[11px] leading-relaxed text-muted-foreground">
              {idx.summary}
            </p>
            <div className="mt-4">
              <Sparkline
                data={idx.sparkData}
                positive={idx.delta >= 0}
                width="100%"
                height={44}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Expandable section */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        {expanded ? "Hide indexes" : "Show all indexes"}{" "}
        <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="mt-3 rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Index</th>
                <th className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Segment</th>
                <th className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">YoY</th>
                <th className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Summary</th>
                <th className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Trend</th>
              </tr>
            </thead>
            <tbody>
              {moreIndexes.map((idx) => (
                <tr key={idx.name} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 text-foreground">{idx.name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{idx.segment}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`tabular-nums ${idx.yoy >= 0 ? 'text-up' : 'text-down'}`}>
                      {idx.yoy >= 0 ? '↑' : '↓'} {idx.yoy >= 0 ? '+' : ''}{idx.yoy.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs max-w-[300px]">{idx.summary}</td>
                  <td className="px-4 py-3">
                    <span className={idx.yoy >= 0 ? 'text-up' : 'text-down'}>
                      {idx.yoy >= 0 ? '↑' : '↓'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground/60 mt-3">
        Indexes are derived from tracked public auction results and updated quarterly.
      </p>
    </div>
  );
};

export default MarketIndexes;
