import AppLayout from "@/components/layout/AppLayout";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import MarketMovers from "@/components/dashboard/MarketMovers";
import HagertyIndexes from "@/components/dashboard/HagertyIndexes";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import EndingSoonPanel from "@/components/dashboard/EndingSoonPanel";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import DashboardSearch from "@/components/dashboard/DashboardSearch";

const Dashboard = () => (
  <AppLayout rightPanel={<EndingSoonPanel />}>
    {/* Top bar */}
    <div className="flex items-center gap-4 mb-8">
      <DashboardSearch />
    </div>

    <MarketSnapshot />
    <MarketMovers />
    <HagertyIndexes />
    <ScreenerTable />
    <DashboardHeatMap />
  </AppLayout>
);

export default Dashboard;
