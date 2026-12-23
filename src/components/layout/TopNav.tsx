import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/hooks/use-sign-out";
import { useAuth } from "@/lib/useAuth";
import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import BrandLogo from "@/components/brand/BrandLogo";
import { useCommandPalette } from "@/hooks/use-command-palette";
import { useWindowEvent } from "@/hooks/use-window-event";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Dashboard", short: "Home", path: "/dashboard" },
  { label: "My Garage", short: "Garage", path: "/garage" },
  { label: "Live Auctions", short: "Live", path: "/auctions" },
  { label: "Research", short: "Research", path: "/research" },
];

const TopNav = () => {
  const location = useLocation();
  const queryClient = useQueryClient();
  const prefetchModels = useCallback(() => {
    import("@/lib/auctionsQueries").then(
      (queries) => queries.prefetchMarketModels(queryClient),
      () => {},
    );
  }, [queryClient]);
  const { Palette, searchOpen, setSearchOpen, openSearch, toggleSearch, returnFocus } =
    useCommandPalette(prefetchModels);
  const { session } = useAuth();
  const navigate = useNavigate();

  useWindowEvent(
    "keydown",
    (event) => {
      const isK = event.key?.toLowerCase() === "k" || event.code === "KeyK";
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && isK) {
        event.preventDefault();
        if (event.repeat) return;
        toggleSearch(document.activeElement as HTMLElement | null);
      }
    },
    { capture: true },
  );

  const { signOut, dialog, note } = useSignOut();

  return (
    <>
      <header className="fixed left-0 right-0 top-0 z-40 flex h-14 print:hidden items-stretch border-b border-border bg-background/90 px-3 backdrop-blur-xl sm:px-6">
        <Link to="/dashboard" className="mr-2 flex items-center sm:mr-10">
          <BrandLogo wordmarkClassName="hidden text-[12px] md:inline" markClassName="h-[18px] w-[18px]" />
        </Link>

        <nav className="flex items-stretch" aria-label="Primary">
          {navItems.map((item) => {
            const active =
              location.pathname === item.path ||
              (item.path === "/dashboard" && location.pathname === "/") ||
              (item.path === "/research" && location.pathname.startsWith("/research/"));
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center whitespace-nowrap border-l border-border px-2 font-mono text-[11px] tracking-[0.04em] transition-colors last:border-r sm:px-5 sm:text-xs sm:tracking-[0.06em]",
                  active
                    ? "text-foreground shadow-[inset_0_-2px_0_hsl(var(--foreground))]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-4">
          <button
            type="button"
            onClick={(e) => openSearch(e.currentTarget)}
            onPointerEnter={prefetchModels}
            onFocus={prefetchModels}
            aria-keyshortcuts="Meta+K Control+K"
            className="flex h-10 w-10 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground sm:h-8 sm:w-8 lg:w-[300px] lg:justify-start lg:gap-2 lg:px-2.5 xl:w-[340px]"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="sr-only lg:hidden">Search models</span>
            <span className="hidden font-mono text-xs lg:inline">Search models…</span>
            <kbd aria-hidden className="ml-auto hidden border border-border px-1.5 py-px font-mono text-[10px] text-muted-foreground lg:inline">
              ⌘K
            </kbd>
          </button>
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account"
                className="flex h-10 w-10 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground sm:h-8 sm:w-8"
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
              className="flex min-h-10 items-center whitespace-nowrap px-1 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-opacity hover:opacity-80"
            >
              Sign in
            </Link>
          )}
        </div>
      </header>
      {note && <p role="alert" className="fixed right-3 top-14 z-40 bg-surface p-3 text-sm text-foreground">{note}</p>}
      {dialog}
      {Palette && <Palette open={searchOpen} onOpenChange={setSearchOpen} returnFocus={returnFocus} />}
    </>
  );
};

export default TopNav;
