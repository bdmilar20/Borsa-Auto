import SectionLabel from "@/components/shared/SectionLabel";

/**
 * Fixed market context, above the range selector because none of it moves with
 * the window.
 *
 * `tone` is not a styling free-for-all: green and red are reserved for price
 * appreciation and depreciation, so a rise in auction *volume* is neutral here
 * even though it is good news. Colouring it green would teach the reader that
 * green means "up and to the right", which is exactly the habit that makes the
 * rest of the page unreadable.
 */
const stats: { label: string; value: string; note: string; tone: "up" | "down" | "neutral" }[] = [
  { label: "Borsa Market Rating", value: "58.28", note: "15-year low", tone: "down" },
  { label: "Median Sale Price", value: "$27,500", note: "−20% from 2022 peak", tone: "down" },
  { label: "Online Auctions (annual)", value: "50,000+", note: "+6% YoY volume", tone: "neutral" },
  { label: "Top Sale (2025)", value: "1954 Mercedes-Benz W196 R", note: "$53M", tone: "neutral" },
];

const toneClass = {
  up: "text-up",
  down: "text-down",
  neutral: "text-muted-foreground",
} as const;

const MarketSnapshot = () => (
  <div className="mb-6">
    <div className="flex items-center gap-6 overflow-x-auto px-1 py-3">
      <SectionLabel className="shrink-0">MARKET SNAPSHOT</SectionLabel>
      <div className="h-4 w-px shrink-0 bg-border" />
      {stats.map((stat, i) => (
        <div key={stat.label} className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-muted-foreground">{stat.label}:</span>
          <span className="text-xs font-medium text-foreground">{stat.value}</span>
          <span className={`text-[11px] tabular-nums ${toneClass[stat.tone]}`}>{stat.note}</span>
          {i < stats.length - 1 && <div className="ml-4 h-3 w-px bg-border" />}
        </div>
      ))}
    </div>
  </div>
);

export default MarketSnapshot;
