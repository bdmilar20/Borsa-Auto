import AppLayout from "@/components/layout/AppLayout";
import HeadlineIndex from "@/components/dashboard/HeadlineIndex";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import MarketMovers from "@/components/dashboard/MarketMovers";
import MarketIndexes from "@/components/dashboard/MarketIndexes";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import EndingSoonPanel from "@/components/dashboard/EndingSoonPanel";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import DashboardSearch from "@/components/dashboard/DashboardSearch";
import WatchlistRail from "@/components/dashboard/WatchlistRail";
import RangeChips from "@/components/shared/RangeChips";
import { usePersistentState } from "@/lib/usePersistentState";
import { RangeKey, isRangeKey } from "@/lib/marketMetrics";

/**
 * The dashboard owns one piece of state: the time window.
 *
 * Every panel below reads it, so the movers, the indexes, the screener's change
 * column and the heat map are all measuring the same thing. They used to each
 * pick a private window — 6mo here, 3/6/12 there, a separate toggle on the heat
 * map — and no two numbers on the page were comparable.
 */
const Dashboard = () => {
  const [storedRange, setRange] = usePersistentState<RangeKey>("borsa.dashboard.range", "1Y");
  // A persisted key from an older build may no longer exist.
  const range: RangeKey = isRangeKey(storedRange) ? storedRange : "1Y";

  return (
    <AppLayout
      rightPanel={
        <>
          <WatchlistRail range={range} />
          <EndingSoonPanel />
        </>
      }
    >
      <div className="mb-8 flex items-center gap-4">
        <DashboardSearch />
        <RangeChips value={range} onChange={setRange} className="shrink-0" />
      </div>

      <MarketSnapshot />
      <HeadlineIndex range={range} onRangeChange={setRange} />
      <MarketMovers range={range} />
      <MarketIndexes range={range} />
      <ScreenerTable range={range} onRangeChange={setRange} />
      <DashboardHeatMap range={range} />
    </AppLayout>
  );
};

export default Dashboard;
