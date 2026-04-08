import { useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import { heatMapData } from "@/data/mockData";

type TimeKey = "change6mo" | "change1yr" | "change3yr";
const timeFilters: { label: string; key: TimeKey }[] = [
  { label: "6 MONTHS", key: "change6mo" },
  { label: "1 YEAR", key: "change1yr" },
  { label: "3 YEARS", key: "change3yr" },
];

function getColor(change: number): string {
  if (change > 15) return "hsl(142, 71%, 30%)";
  if (change > 5) return "hsl(142, 50%, 25%)";
  if (change > -5) return "hsl(240, 4%, 25%)";
  return "hsl(0, 70%, 35%)";
}

const HeatMap = () => {
  const [timeKey, setTimeKey] = useState<TimeKey>("change1yr");
  const maxVol = Math.max(...heatMapData.map(d => d.volume));
  const [hoveredMake, setHoveredMake] = useState<string | null>(null);

  return (
    <AppLayout>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-[28px] font-semibold text-foreground">Market Heat Map</h1>
        <div className="flex gap-1">
          {timeFilters.map(f => (
            <button
              key={f.key}
              onClick={() => setTimeKey(f.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                timeKey === f.key
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-5 gap-2 auto-rows-fr" style={{ gridAutoRows: 'minmax(100px, auto)' }}>
        {heatMapData.map(d => {
          const size = Math.max(1, Math.round((d.volume / maxVol) * 3));
          const change = d[timeKey];
          return (
            <div
              key={d.make}
              className="relative rounded-xl p-4 flex flex-col justify-end cursor-default transition-all hover:scale-[1.02]"
              style={{
                backgroundColor: getColor(change),
                gridColumn: d.volume > 250 ? "span 2" : "span 1",
                gridRow: d.volume > 200 ? "span 2" : "span 1",
                minHeight: size * 60 + 60,
              }}
              onMouseEnter={() => setHoveredMake(d.make)}
              onMouseLeave={() => setHoveredMake(null)}
            >
              <p className="text-foreground font-semibold text-sm">{d.make}</p>
              <p className="text-foreground/70 text-xs tabular-nums">
                {change >= 0 ? "+" : ""}{change.toFixed(1)}%
              </p>
              {hoveredMake === d.make && (
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 rounded-lg px-3 py-2 text-xs z-10" style={{ backgroundColor: '#1A1A1E' }}>
                  <p className="text-foreground font-medium">{d.make}</p>
                  <p className="text-muted-foreground">{change >= 0 ? "+" : ""}{change.toFixed(1)}% · {d.volume} auctions tracked</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AppLayout>
  );
};

export default HeatMap;
