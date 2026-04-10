import SectionLabel from "@/components/shared/SectionLabel";

const stats = [
  { label: "Hagerty Market Rating", value: "58.28", delta: "↓ 15-year low", negative: true },
  { label: "Median Sale Price", value: "$27,500", delta: "↓ -20% from 2022 peak", negative: true },
  { label: "Online Auctions (annual)", value: "50,000+", delta: "↑ +6% YoY", negative: false },
  { label: "Top Sale (2025)", value: "1954 Mercedes-Benz W196 R", delta: "$53M", negative: false },
];

const MarketSnapshot = () => (
  <div className="mb-6">
    <div className="flex items-center gap-6 overflow-x-auto py-3 px-1">
      <SectionLabel className="shrink-0">MARKET SNAPSHOT</SectionLabel>
      <div className="h-4 w-px bg-border shrink-0" />
      {stats.map((s, i) => (
        <div key={i} className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">{s.label}:</span>
          <span className="text-xs font-medium text-foreground">{s.value}</span>
          <span className={`text-[11px] ${s.negative ? 'text-down' : 'text-up'}`}>{s.delta}</span>
          {i < stats.length - 1 && <div className="h-3 w-px bg-border ml-4" />}
        </div>
      ))}
    </div>
  </div>
);

export default MarketSnapshot;
