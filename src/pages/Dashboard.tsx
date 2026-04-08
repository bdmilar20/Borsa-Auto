import AppLayout from "@/components/layout/AppLayout";
import MarketMovers from "@/components/dashboard/MarketMovers";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import EndingSoonPanel from "@/components/dashboard/EndingSoonPanel";
import { Search, Bell, User } from "lucide-react";

const Dashboard = () => (
  <AppLayout
    rightPanel={<EndingSoonPanel />}
  >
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
      <button className="h-10 w-10 flex items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground transition-colors">
        <Bell className="h-4 w-4" />
      </button>
      <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
        <User className="h-4 w-4 text-muted-foreground" />
      </div>
    </div>

    <MarketMovers />
    <ScreenerTable />
  </AppLayout>
);

export default Dashboard;
