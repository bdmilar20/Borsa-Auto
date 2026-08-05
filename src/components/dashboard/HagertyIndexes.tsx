import { useState } from "react";
import { ChevronDown } from "lucide-react";
import SectionLabel from "@/components/shared/SectionLabel";
import Sparkline from "@/components/shared/Sparkline";

const featuredIndexes = [
  {
    name: "Hagerty Market Index",
    value: "58.28",
    delta: -3.4,
    summary: "Broad market health score at 15-year low. Down in 37 of past 43 months since 2022 peak.",
    sparkData: [82, 80, 78, 74, 72, 70, 68, 65, 62, 60, 59, 58],
    trend: "declining" as const,
  },
  {
    name: "RADindex",
    value: "+2%",
    delta: 2.0,
    summary: "1980s–90s collectibles rising. VW GTI Mk II up 29% this quarter leading the pack.",
    sparkData: [40, 41, 42, 41, 43, 44, 45, 44, 46, 47, 48, 49],
    trend: "rising" as const,
  },
  {
    name: "German Cars Index",
    value: "+1%",
    delta: 1.0,
    summary: "BMW, Mercedes, Porsche classics essentially flat for 6 of last 7 quarters.",
    sparkData: [60, 61, 60, 61, 60, 59, 60, 61, 60, 61, 60, 61],
    trend: "flat" as const,
  },
  {
    name: "American Muscle",
    value: "-10%",
    delta: -10.0,
    summary: "15 muscle cars tracked. First gain in Q1 2025 after year-long slide — early recovery signal.",
    sparkData: [90, 88, 85, 82, 80, 78, 76, 74, 73, 72, 72, 73],
    trend: "recovering" as const,
  },
];

const moreIndexes = [
  { name: "Ferrari Index", segment: "Enzo-era cars", yoy: -9.0, summary: "Continued softening in mid-tier 308/328 models; top-tier holding steady." },
  { name: "British Cars Index", segment: "UK classics", yoy: -7.0, summary: "Worst performer this period. Jaguar E-Types and Aston DB5s dragging the index." },
  { name: "1950s American Classics", segment: "Post-war Americana", yoy: -3.0, summary: "Aging collector demographic reducing demand. Tri-Five Chevys off 8%." },
  { name: "Affordable Classics", segment: "Sub-$30K", yoy: -4.0, summary: "Post-COVID correction continuing as speculative buyers exit the market." },
  { name: "Collectible Trucks & SUVs", segment: "Trucks & SUVs", yoy: 5.0, summary: "Strongest gainer this quarter. Early Broncos and FJ40s leading." },
  { name: "Blue Chip Index", segment: "Top-tier collectibles", yoy: -1.2, summary: "High-end auction market stable. Ferrari 250 GTO benchmark holds." },
  { name: "Hagerty Hundred", segment: "Top 100 cars", yoy: -6.0, summary: "100 most popular collector cars — inflation-adjusted value at all-time low." },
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

const HagertyIndexes = () => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-8">
      <SectionLabel className="mb-3">HAGERTY INDEXES</SectionLabel>
      <div className="grid grid-cols-4 gap-3">
        {featuredIndexes.map((idx) => (
          <a
            key={idx.name}
            href="https://www.hagerty.com/media/market-trends/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-hover block"
          >
            <p className="text-[13px] text-muted-foreground mb-1">{idx.name}</p>
            <div className="flex items-end justify-between mb-2">
              <p className="text-2xl font-semibold text-foreground tabular-nums">{idx.value}</p>
              <Sparkline data={idx.sparkData} positive={idx.delta >= 0} width={48} height={28} />
            </div>
            <p className={`text-xs font-medium ${getTrendColor(idx.trend)} mb-2`}>
              {getTrendLabel(idx.trend)}
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">{idx.summary}</p>
          </a>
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
                  <td className="px-4 py-3">
                    <a
                      href="https://www.hagerty.com/media/market-trends/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-foreground hover:text-highlight transition-colors"
                    >
                      {idx.name}
                    </a>
                  </td>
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
        Index data via{" "}
        <a
          href="https://www.hagerty.com/media/market-trends/"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-highlight transition-colors underline"
        >
          Hagerty Price Guide
        </a>
        , updated quarterly.
      </p>
    </div>
  );
};

export default HagertyIndexes;
