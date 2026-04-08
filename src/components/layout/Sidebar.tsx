import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, Search, Radio, Warehouse, Grid3X3, User, Gauge } from "lucide-react";
import { useState } from "react";
import PlansModal from "@/components/plans/PlansModal";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Search", path: "/search", icon: Search },
  { label: "Live Auctions", path: "/auctions", icon: Radio },
  { label: "My Garage", path: "/garage", icon: Warehouse },
  { label: "Heat Map", path: "/heatmap", icon: Grid3X3 },
];

const AppSidebar = () => {
  const location = useLocation();
  const [plansOpen, setPlansOpen] = useState(false);

  return (
    <>
      <aside className="fixed left-0 top-0 z-40 flex h-screen w-[220px] flex-col border-r border-border" style={{ backgroundColor: '#0C0C0E' }}>
        <div className="flex items-center gap-2 px-5 py-6">
          <Gauge className="h-5 w-5 text-amber" />
          <span className="text-lg font-semibold text-foreground">Bourse</span>
        </div>

        <nav className="flex-1 px-3">
          {navItems.map((item) => {
            const active = location.pathname === item.path || (item.path === "/dashboard" && location.pathname === "/");
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors mb-0.5",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r bg-amber" />}
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
              <User className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">Free Plan</span>
              <button onClick={() => setPlansOpen(true)} className="text-xs font-medium text-amber hover:underline text-left">Upgrade</button>
            </div>
          </div>
        </div>
      </aside>
      <PlansModal open={plansOpen} onOpenChange={setPlansOpen} />
    </>
  );
};

export default AppSidebar;
