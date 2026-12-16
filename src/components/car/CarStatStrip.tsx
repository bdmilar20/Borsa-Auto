import StatStrip, { type StatTile } from "@/components/shared/StatStrip";
import { formatCount, formatUsd, formatUsdCompact } from "@/lib/marketMetrics";
import type { MarketModel } from "@/lib/marketModel";
import type { summarizeSales } from "@/lib/salesStats";
import { formatDay } from "@/lib/timeAxis";

/**
 * Six facts above the chart, separated by 1px rules rather than cards. Tiles that
 * need individual sales (volume, lowest, top, latest) appear only once those
 * sales have loaded and contain something; none is estimated.
 */
const CarStatStrip = ({
  car,
  stats,
  loading,
}: {
  car: MarketModel;
  stats: ReturnType<typeof summarizeSales> | null;
  loading: boolean;
}) => {
  const tiles: StatTile[] = [
    { label: "Median", value: formatUsd(car.avgPrice), note: "rolling 3 months" },
    { label: "Sales · 12 mo", value: formatCount(car.auctionVolume) },
  ];
  if (loading) {
    // Placeholders for the tiles that need individual sales, so the strip keeps
    // its shape (and the chart below does not jump) when they arrive.
    for (const label of ["Volume · 12 mo", "Lowest · 12 mo", "Top · 12 mo", "Most recent"]) {
      tiles.push({ label, value: "", note: " ", loading: true });
    }
  } else if (stats && stats.count > 0 && stats.lowest && stats.top) {
    tiles.push(
      { label: "Volume · 12 mo", value: formatUsdCompact(stats.dollarVolume) },
      { label: "Lowest · 12 mo", value: formatUsd(stats.lowest.soldPrice), note: formatDay(stats.lowest.soldDate) },
      { label: "Top · 12 mo", value: formatUsd(stats.top.soldPrice), note: formatDay(stats.top.soldDate) },
    );
  }
  if (!loading && stats?.mostRecent) {
    tiles.push({ label: "Most recent", value: formatUsd(stats.mostRecent.soldPrice), note: formatDay(stats.mostRecent.soldDate) });
  }
  return <StatStrip tiles={tiles} busy={loading} className="mt-5" />;
};

export default CarStatStrip;
