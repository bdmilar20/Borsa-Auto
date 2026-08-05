import { Link, useLocation } from "react-router-dom";
import { Bell, User, Gauge } from "lucide-react";
import { useState } from "react";
import PlansModal from "@/components/plans/PlansModal";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard", path: "/dashboard" },
  { label: "My Garage", path: "/garage" },
  { label: "Live Auctions", path: "/auctions" },
];

const TopNav = () => {
  const location = useLocation();
  const [plansOpen, setPlansOpen] = useState(false);

  return (
    <>
      {/* Was a hardcoded #0C0C0E — a blue-tinted near-black from the old
          palette. A translucent background over the token colour keeps the bar
          legible while making it obvious that content is passing beneath it. */}
      <header className="fixed left-0 right-0 top-0 z-40 flex h-14 items-center border-b border-border bg-background/80 px-6 backdrop-blur-xl">
        {/* Left: Logo */}
        <Link to="/dashboard" className="flex items-center gap-2 mr-8">
          <Gauge className="h-5 w-5 text-highlight" />
          <span className="font-display text-[21px] leading-none text-foreground">Borsa Auto</span>
        </Link>

        {/* Center: Nav links */}
        <nav className="flex items-center gap-1 flex-1 justify-center">
          {navItems.map((item) => {
            const active = location.pathname === item.path || (item.path === "/dashboard" && location.pathname === "/");
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "relative px-4 py-1.5 rounded-md text-sm font-medium transition-colors",
                  active
                    ? "text-foreground bg-surface"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-[2px] rounded-full bg-highlight" />}
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Bell + Avatar + Plan */}
        <div className="flex items-center gap-3">
          <button className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors">
            <Bell className="h-4 w-4" />
          </button>
          <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
            <User className="h-4 w-4 text-muted-foreground" />
          </div>
          <button onClick={() => setPlansOpen(true)} className="text-xs font-medium text-highlight hover:underline">
            Free Plan
          </button>
        </div>
      </header>
      <PlansModal open={plansOpen} onOpenChange={setPlansOpen} />
    </>
  );
};

export default TopNav;
