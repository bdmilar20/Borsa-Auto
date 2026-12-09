import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { useState } from "react";
import PlansModal from "@/components/plans/PlansModal";
import BrandLogo from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard", path: "/dashboard" },
  { label: "My Garage", path: "/garage" },
  { label: "Live Auctions", path: "/auctions" },
  { label: "Methodology", path: "/methodology" },
];

const TopNav = () => {
  const location = useLocation();
  const [plansOpen, setPlansOpen] = useState(false);
  const { session } = useAuth();
  const navigate = useNavigate();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  };

  return (
    <>
      {/* Direction A app bar: true black, 1px rules between tabs, mono labels,
          and a 2px inset rule under the active tab instead of a pill. */}
      <header className="fixed left-0 right-0 top-0 z-40 flex h-14 items-stretch border-b border-border bg-background/90 px-6 backdrop-blur-xl">
        <Link to="/dashboard" className="mr-10 flex items-center">
          <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px] w-[18px]" />
        </Link>

        <nav className="flex items-stretch" aria-label="Primary">
          {navItems.map((item) => {
            const active = location.pathname === item.path || (item.path === "/dashboard" && location.pathname === "/");
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center border-l border-border px-5 font-mono text-xs tracking-[0.06em] transition-colors last:border-r",
                  active
                    ? "text-foreground shadow-[inset_0_-2px_0_hsl(var(--foreground))]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-4">
          <button
            aria-label="Notifications"
            className="flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <Bell className="h-4 w-4" />
          </button>
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account"
                className="flex h-8 w-8 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground"
              >
                <User className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-none">
                <DropdownMenuLabel className="font-normal">
                  {session.user.user_metadata?.full_name && (
                    <span className="block truncate text-foreground">{session.user.user_metadata.full_name}</span>
                  )}
                  <span className="block truncate text-muted-foreground">{session.user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/settings")}>Settings</DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              to="/login"
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-opacity hover:opacity-80"
            >
              Sign in
            </Link>
          )}
          <button
            onClick={() => setPlansOpen(true)}
            className="font-mono text-[11px] uppercase tracking-[0.1em] text-highlight transition-colors hover:text-foreground"
          >
            Free plan
          </button>
        </div>
      </header>
      <PlansModal open={plansOpen} onOpenChange={setPlansOpen} />
    </>
  );
};

export default TopNav;
