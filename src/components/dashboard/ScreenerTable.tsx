import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpDown } from "lucide-react";
import { cars, Car } from "@/data/mockData";
import Sparkline, { toPercentChange } from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";

type SortKey = "avgPrice" | "change3mo" | "change6mo" | "change1yr" | "auctionVolume";

// Market insight badges for select cars
const insightBadges: Record<string, { label: string; color: string }> = {
  "toyota-land-cruiser-80": { label: "Trending", color: "text-highlight" },
  "honda-s2000-ap1": { label: "Cooling", color: "text-down" },
  "fiat-124-spider": { label: "Undervalued", color: "text-up" },
};

/**
 * One y-domain shared by every row's trend chart.
 *
 * The TREND column only means anything if the rows can be read against each
 * other. Each series is normalised to percent change from its own starting
 * point (so a $22k car and a $118k car are on the same axis), then all of them
 * are drawn against these common bounds. Without this, Recharts auto-fits each
 * chart to its own range and every row looks like the same swoop regardless of
 * whether it moved 1% or 40%.
 */
const trendDomain = ((): [number, number] => {
  const points = cars.flatMap((car) => toPercentChange(car.priceHistory).slice(-12));
  if (points.length === 0) return [0, 1];
  const min = Math.min(...points);
  const max = Math.max(...points);
  // Guard the degenerate case where every series is perfectly flat.
  return min === max ? [min - 1, max + 1] : [min, max];
})();

const ScreenerTable = () => {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("change1yr");
  const [sortAsc, setSortAsc] = useState(false);

  const sorted = [...cars].sort((a, b) => {
    const diff = a[sortKey] - b[sortKey];
    return sortAsc ? diff : -diff;
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const SortHeader = ({ label, k }: { label: string; k: SortKey }) => (
    <th
      className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground cursor-pointer hover:text-foreground select-none"
      onClick={() => handleSort(k)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <ArrowUpDown className="h-3 w-3" />
      </span>
    </th>
  );

  return (
    <div className="mt-8">
      <SectionLabel className="mb-3">MARKET SCREENER</SectionLabel>
      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Make + Model</th>
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Years</th>
              <SortHeader label="Avg Price" k="avgPrice" />
              <SortHeader label="3mo" k="change3mo" />
              <SortHeader label="6mo" k="change6mo" />
              <SortHeader label="1yr" k="change1yr" />
              <SortHeader label="Volume" k="auctionVolume" />
              <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Trend</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((car) => {
              const badge = insightBadges[car.id];
              return (
                <tr
                  key={car.id}
                  className="border-b border-border cursor-pointer transition-colors hover:bg-surface-hover"
                  onClick={() => navigate(`/car/${car.id}`)}
                >
                  <td className="px-4 py-3">
                    <span className="text-foreground font-medium">{car.make} {car.model}</span>
                    {badge && (
                      <span className={`ml-2 text-[11px] font-medium ${badge.color}`}>{badge.label}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{car.yearStart}–{car.yearEnd}</td>
                  <td className="px-4 py-3 text-foreground tabular-nums">${car.avgPrice.toLocaleString()}</td>
                  <td className="px-4 py-3"><DeltaBadge value={car.change3mo} className="text-[13px]" /></td>
                  <td className="px-4 py-3"><DeltaBadge value={car.change6mo} className="text-[13px]" /></td>
                  <td className="px-4 py-3"><DeltaBadge value={car.change1yr} className="text-[13px]" /></td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">{car.auctionVolume}</td>
                  <td className="px-4 py-3">
                    <Sparkline
                      data={car.priceHistory}
                      positive={car.change1yr >= 0}
                      width={72}
                      height={26}
                      normalize
                      domain={trendDomain}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ScreenerTable;
