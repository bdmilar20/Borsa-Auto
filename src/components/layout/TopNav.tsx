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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import BrandLogo from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

/* `short` is what fits a 375px bar; the full label returns from `sm` up. */
const navItems = [
  { label: "Dashboard", short: "Home", path: "/dashboard" },
  { label: "My Garage", short: "Garage", path: "/garage" },
  { label: "Live Auctions", short: "Live", path: "/auctions" },
  { label: "Research", short: "Research", path: "/research" },
];

// Loaded on first open: the palette brings cmdk, the dialog and the full model
// list query, none of which a page needs until someone searches.
const CommandPalette = lazy(() => import("@/components/command/CommandPalette"));

const TopNav = () => {
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  // Where keyboard focus was when the palette opened, so closing it puts focus
  // back there instead of on <body> (WCAG 2.4.3). The palette opens without a
  // Radix trigger, so Radix has nothing to return focus to on its own.
  const returnFocus = useRef<HTMLElement | null>(null);
  const searchOpenRef = useRef(false);
  useEffect(() => {
    searchOpenRef.current = searchOpen;
  }, [searchOpen]);
  // Stays mounted after the first open so the dialog can animate closed.
  const [paletteUsed, setPaletteUsed] = useState(false);
  if (searchOpen && !paletteUsed) setPaletteUsed(true);
  const { session } = useAuth();
  const navigate = useNavigate();

  // ⌘K (Ctrl+K elsewhere) opens the command palette from any page. Listens in the
  // capture phase so a component that stops key events (the chart owns keyboard
  // focus for its crosshair) cannot swallow it, and accepts `code` as well as `key`
  // so a synthetic event that sets only one of them still works.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isK = event.key?.toLowerCase() === "k" || event.code === "KeyK";
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && isK) {
        event.preventDefault();
        if (event.repeat) return;
        if (!searchOpenRef.current) returnFocus.current = document.activeElement as HTMLElement | null;
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  };

  return (
    <>
      {/* Direction A app bar: true black, 1px rules between tabs, mono labels,
          and a 2px inset rule under the active tab instead of a pill. */}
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
          {/* A command field, not a button: Bloomberg's command line, reached with ⌘K. */}
          <button
            type="button"
            onClick={(e) => {
              returnFocus.current = e.currentTarget;
              setSearchOpen(true);
            }}
            // Named by its text, not an aria-label: the label must contain what
            // sighted users read (WCAG 2.5.3). Below md only the icon shows, so
            // the sr-only span names it there.
            aria-keyshortcuts="Meta+K Control+K"
            className="flex h-10 w-10 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground sm:h-8 sm:w-8 md:w-[200px] md:justify-start md:gap-2 md:px-2.5 lg:w-[300px] xl:w-[340px]"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="sr-only md:hidden">Search models</span>
            <span className="hidden font-mono text-xs md:inline">Search models…</span>
            <kbd aria-hidden className="ml-auto hidden border border-border px-1.5 py-px font-mono text-[10px] text-muted-foreground md:inline">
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
      {paletteUsed && (
        <Suspense fallback={null}>
          <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} returnFocus={returnFocus} />
        </Suspense>
      )}
    </>
  );
};

export default TopNav;
