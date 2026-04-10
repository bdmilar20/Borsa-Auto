import AppLayout from "@/components/layout/AppLayout";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import MarketMovers from "@/components/dashboard/MarketMovers";
import HagertyIndexes from "@/components/dashboard/HagertyIndexes";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import EndingSoonPanel from "@/components/dashboard/EndingSoonPanel";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import { Search } from "lucide-react";

const Dashboard = () => (
  <AppLayout rightPanel={<EndingSoonPanel />}>
    {/* Top bar */}
    <div className="flex items-center gap-4 mb-8">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search makes, models, years..."
          className="w-full h-10 rounded-lg border border-border bg-card pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-amber"
        />
      </div>
    </div>

    <MarketSnapshot />
    <MarketMovers />
    <HagertyIndexes />
    <ScreenerTable />
    <DashboardHeatMap />
  </AppLayout>
);

export default Dashboard;
