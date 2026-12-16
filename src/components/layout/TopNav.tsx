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
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import BrandLogo from "@/components/brand/BrandLogo";
import { nextFrame, whenIdle } from "@/lib/timers";
import { cn } from "@/lib/utils";

/* `short` is what fits a 375px bar; the full label returns from `sm` up. */
const navItems = [
  { label: "Dashboard", short: "Home", path: "/dashboard" },
  { label: "My Garage", short: "Garage", path: "/garage" },
  { label: "Live Auctions", short: "Live", path: "/auctions" },
  { label: "Research", short: "Research", path: "/research" },
];

// Kept out of the entry chunk: the palette brings cmdk, the dialog and the full
// model list query, none of which a page needs to paint. The chunk is fetched
// when the browser is idle and the palette mounts closed as soon as it lands,
// as it did when it was bundled: Radix's focus return depends on the dialog
// mounting closed and opening later, not mounting open. The model list itself
// (~360 KB) waits for intent: hover or focus on the search field, or opening it.
type PaletteComponent = (typeof import("@/components/command/CommandPalette"))["default"];
let palette: Promise<PaletteComponent> | null = null;
const loadPalette = () =>
  (palette ??= import("@/components/command/CommandPalette").then(
    (module) => module.default,
    (error) => {
      palette = null;
      throw error;
    },
  ));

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
  const [Palette, setPalette] = useState<PaletteComponent | null>(null);
  const queryClient = useQueryClient();
  // Imported on demand so the query code stays out of the entry chunk.
  const prefetchModels = useCallback(() => {
    import("@/lib/auctionsQueries").then(
      (queries) => queries.prefetchMarketModels(queryClient),
      () => {},
    );
  }, [queryClient]);
  const cancelOpenFrame = useRef<(() => void) | null>(null);
  useEffect(() => {
    let live = true;
    const cancelIdle = whenIdle(
      () =>
        loadPalette().then(
          (component) => live && setPalette(() => component),
          () => {},
        ),
      1500,
    );
    return () => {
      live = false;
      cancelIdle();
      cancelOpenFrame.current?.();
    };
  }, []);

  // Opens search, first waiting for the palette's chunk if it has not landed.
  // Presses while it loads are ignored: the shortcut toggles, and a second
  // press must not close a palette the user has not yet seen open.
  const loading = useRef(false);
  const paletteRef = useRef<PaletteComponent | null>(null);
  paletteRef.current = Palette;
  const openSearch = useCallback((from: HTMLElement | null) => {
    returnFocus.current = from;
    prefetchModels();
    if (paletteRef.current) return setSearchOpen(true);
    if (loading.current) return;
    loading.current = true;
    loadPalette()
      .then((component) => {
        setPalette(() => component);
        // Open on the next frame, after the dialog has mounted closed.
        cancelOpenFrame.current?.();
        cancelOpenFrame.current = nextFrame(() => {
          cancelOpenFrame.current = null;
          setSearchOpen(true);
        });
      })
      .catch(() => {})
      .finally(() => {
        loading.current = false;
      });
  }, [prefetchModels]);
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
        if (event.repeat || loading.current) return;
        if (searchOpenRef.current) setSearchOpen(false);
        else openSearch(document.activeElement as HTMLElement | null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [openSearch]);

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
            onClick={(e) => openSearch(e.currentTarget)}
            onPointerEnter={prefetchModels}
            onFocus={prefetchModels}
            // Named by its text, not an aria-label: the label must contain what
            // sighted users read (WCAG 2.5.3). Below lg only the icon shows (on a
            // tablet the full nav leaves no room for the field), so the sr-only
            // span names it there.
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
      {Palette && <Palette open={searchOpen} onOpenChange={setSearchOpen} returnFocus={returnFocus} />}
    </>
  );
};

export default TopNav;
