import { useMemo, type CSSProperties } from "react";
import AppLayout from "@/components/layout/AppLayout";
import BrandLogo from "@/components/brand/BrandLogo";
import { usePreferences } from "@/lib/preferences";
import { visiblePanels, type PanelId } from "@/lib/dashboardLayout";
import { DEFAULT_GRIDS, GRID_COLS, GRID_GAP, GRID_ROW, readingOrder, sanitizeGrid, type GridItem } from "@/lib/dashboardGrid";
import { useDashboardBreakpoint } from "@/lib/useDashboardBreakpoint";

/*
 * Suspense fallbacks for the lazily loaded pages. Each one takes the space the
 * page will take, so the page's arrival replaces it without shifting anything,
 * and each imports only what the entry chunk already carries (the app shell,
 * preferences, the pure grid module): a fallback that pulled in charts would
 * defeat the split.
 */

/**
 * The top bar's frame without its controls. A skeleton is replaced wholesale
 * when its page arrives, so a live nav here would let someone open search or a
 * menu that then vanishes, taking keyboard focus with it.
 */
const InertNav = () => (
  <header
    aria-hidden
    className="fixed left-0 right-0 top-0 z-40 flex h-14 items-center border-b border-border bg-background/90 px-3 backdrop-blur-xl print:hidden sm:px-6"
  >
    <BrandLogo wordmarkClassName="hidden text-[12px] md:inline" markClassName="h-[18px] w-[18px]" />
  </header>
);

const Bar = ({ className = "" }: { className?: string }) => (
  <div aria-hidden className={`animate-pulse bg-muted motion-reduce:animate-none ${className}`} />
);

/** Flow-mode heights of each panel as it first renders, so a phone's first paint matches the page. */
const FLOW_HEIGHT: Record<PanelId, string> = {
  index: "h-[627px] sm:h-[576px]",
  watchlist: "h-[150px]",
  movers: "h-[326px]",
  indexes: "h-[804px]",
  heatmap: "h-[235px]",
  screener: "h-[251px]",
};

const PanelSkeleton = ({ style, className = "" }: { style?: CSSProperties; className?: string }) => (
  <div className={`flex min-w-0 flex-col border border-border bg-background ${className}`} style={style}>
    <div className="flex h-9 shrink-0 items-center border-b border-border px-4">
      <Bar className="h-2.5 w-24" />
    </div>
    <div className="flex-1 p-4">
      <Bar className="h-full w-full opacity-40" />
    </div>
  </div>
);

/** The dashboard's grid with the user's own layout, every panel an empty frame. */
export const DashboardSkeleton = () => {
  const { preferences } = usePreferences();
  const breakpoint = useDashboardBreakpoint();
  const gridKey = breakpoint === "flow" ? "lg" : breakpoint;
  const { order, hidden, grid } = preferences.layout;
  const visibleKey = visiblePanels(order, hidden).join();
  const stored = grid?.[gridKey];
  const layout = useMemo(
    () => sanitizeGrid(stored, visibleKey.split(",") as PanelId[], DEFAULT_GRIDS[gridKey]),
    [stored, visibleKey, gridKey],
  );

  return (
    <AppLayout header={<InertNav />}>
      <div role="status" aria-label="Loading dashboard">
        <div className="mb-3 min-h-7" />
        {breakpoint === "flow" ? (
          <div className="grid grid-cols-1 gap-3">
            {readingOrder(layout).map((id) => (
              <PanelSkeleton key={id} className={FLOW_HEIGHT[id]} />
            ))}
          </div>
        ) : (
          <div
            className="grid"
            style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`, gridAutoRows: `${GRID_ROW}px`, gap: `${GRID_GAP}px` }}
          >
            {layout.map((it: GridItem) => (
              <PanelSkeleton key={it.i} style={{ gridColumn: `${it.x + 1} / span ${it.w}`, gridRow: `${it.y + 1} / span ${it.h}` }} />
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};

/** A document page in the app shell: a heading, a lede and a few content blocks. */
export const PageSkeleton = () => (
  <AppLayout header={<InertNav />}>
    <div role="status" aria-label="Loading page" className="space-y-6">
      <div className="space-y-3">
        <Bar className="h-3 w-28" />
        <Bar className="h-8 w-72 max-w-full" />
        <Bar className="h-3 w-96 max-w-full" />
      </div>
      <Bar className="h-[320px] w-full opacity-40" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Bar className="h-40 opacity-40" />
        <Bar className="h-40 opacity-40" />
      </div>
    </div>
  </AppLayout>
);

/** Full-screen pages outside the shell (sign-in, callback, 404): background only. */
export const BlankSkeleton = () => <div role="status" aria-label="Loading" className="min-h-screen bg-background" />;
