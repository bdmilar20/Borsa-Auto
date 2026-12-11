import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Check, LayoutGrid } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import AppFooter from "@/components/layout/AppFooter";
import HeadlineIndex from "@/components/dashboard/HeadlineIndex";
import MarketMovers from "@/components/dashboard/MarketMovers";
import MarketIndexes from "@/components/dashboard/MarketIndexes";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import WatchlistPanel from "@/components/dashboard/WatchlistPanel";
import CustomizeSheet from "@/components/dashboard/CustomizeSheet";
import DashboardGrid from "@/components/dashboard/DashboardGrid";
import { PanelFrameContext } from "@/components/dashboard/panelFrame";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePersistentState } from "@/lib/usePersistentState";
import { CHART_RANGES, RangeKey, isRangeKey, rangeLabel } from "@/lib/marketMetrics";
import { DEFAULT_PREFERENCES, usePreferences, useUpdatePreferences } from "@/lib/preferences";
import { DEFAULT_LAYOUT, PanelId, resolveOrder, toggleHidden, visiblePanels } from "@/lib/dashboardLayout";
import { DEFAULT_GRIDS, readingOrder, sanitizeGrid, type GridBreakpoint, type GridLayout, type StoredGrids } from "@/lib/dashboardGrid";
import { useDashboardBreakpoint } from "@/lib/useDashboardBreakpoint";
import { cn } from "@/lib/utils";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

/** Padding and row height for every panel; the density toggle swaps these two numbers. */
const DENSITY_VARS: Record<"comfortable" | "compact", CSSProperties> = {
  comfortable: { "--dash-pad": "16px", "--dash-row": "52px" } as CSSProperties,
  compact: { "--dash-pad": "10px", "--dash-row": "36px" } as CSSProperties,
};

const toolbarButton =
  "inline-flex h-7 items-center gap-1.5 border border-border px-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/**
 * The dashboard owns two pieces of state: the time window, set by the index
 * chart's range buttons, and the panel layout.
 *
 * The window: every panel reads it, so the movers, the indexes, the screener's
 * change column and the heat map all measure the same thing. It persists as the
 * `defaultRange` preference (Supabase, or localStorage until the migration is
 * applied). Older builds kept it in `borsa.dashboard.range`; that key is still
 * written, and read when the preference is still at its default.
 *
 * The layout: a tiling grid on screens `lg` and up (`DashboardGrid`), one per
 * breakpoint, stored in the `layout.grid` preference once the user arranges it;
 * below `lg`, one column in the grid's reading order. "Arrange" toggles edit
 * mode; outside it the grid is static.
 */
const Dashboard = () => {
  useDocumentTitle("Dashboard");
  const { preferences } = usePreferences();
  const updatePreferences = useUpdatePreferences();
  const [legacyRange, setLegacyRange] = usePersistentState<string>("borsa.dashboard.range", DEFAULT_PREFERENCES.defaultRange);
  const breakpoint = useDashboardBreakpoint();
  const [editRequested, setEditRequested] = useState(false);
  // Narrow screens cannot edit; the request is remembered for when the window widens.
  const editing = editRequested && breakpoint !== "flow";

  // The chart offers CHART_RANGES only; a stored 3Y (from the old chips) would select nothing.
  const usable = (key: unknown): RangeKey | undefined =>
    isRangeKey(key) && CHART_RANGES.includes(key) ? key : undefined;
  const fromPrefs = usable(preferences.defaultRange);
  const range: RangeKey =
    fromPrefs && fromPrefs !== DEFAULT_PREFERENCES.defaultRange
      ? fromPrefs
      : (usable(legacyRange) ?? fromPrefs ?? DEFAULT_PREFERENCES.defaultRange);

  const setRange = (next: RangeKey) => {
    setLegacyRange(next);
    updatePreferences.mutate({ defaultRange: next });
  };

  const { order, hidden } = preferences.layout;
  const stored: StoredGrids = preferences.layout.grid ?? {};
  const visible = visiblePanels(order, hidden);
  const gridKey: GridBreakpoint = breakpoint === "flow" ? "lg" : breakpoint;
  // Keyed on contents: `visible` is a new array every render.
  const visibleKey = visible.join();
  const storedLayout = stored[gridKey];
  const layout = useMemo(
    () => sanitizeGrid(storedLayout, visibleKey.split(",") as PanelId[], DEFAULT_GRIDS[gridKey]),
    [storedLayout, visibleKey, gridKey],
  );

  const saveGrid = useCallback(
    (next: GridLayout) =>
      updatePreferences.mutate({
        layout: { ...preferences.layout, grid: { ...preferences.layout.grid, [gridKey]: next } },
      }),
    [gridKey, preferences.layout, updatePreferences],
  );

  /** Hiding or showing a panel re-tiles every layout the user has saved. */
  const togglePanel = (id: PanelId) => {
    const nextHidden = toggleHidden(hidden, id);
    const nextVisible = visiblePanels(order, nextHidden);
    const grid: StoredGrids = {};
    for (const key of Object.keys(stored) as GridBreakpoint[]) {
      grid[key] = sanitizeGrid(stored[key], nextVisible, DEFAULT_GRIDS[key]);
    }
    updatePreferences.mutate({ layout: { order: resolveOrder(order), hidden: nextHidden, grid } });
  };

  const resetLayout = () => updatePreferences.mutate({ layout: DEFAULT_LAYOUT, density: DEFAULT_PREFERENCES.density });

  // Escape leaves edit mode, unless a dialog or popover is the thing being closed.
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) setEditRequested(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  const render = (id: PanelId) => {
    switch (id) {
      case "index":
        return <HeadlineIndex key={id} range={range} onRangeChange={setRange} />;
      case "watchlist":
        return <WatchlistPanel key={id} range={range} />;
      case "movers":
        return <MarketMovers key={id} range={range} />;
      case "indexes":
        return <MarketIndexes key={id} range={range} />;
      case "heatmap":
        return <DashboardHeatMap key={id} range={range} />;
      case "screener":
        return <ScreenerTable key={id} range={range} onRangeChange={setRange} />;
    }
  };

  return (
    <AppLayout>
      <h1 className="sr-only">Dashboard</h1>
      <div className="mb-3 flex min-h-7 flex-wrap items-center justify-end gap-3">
        {editing ? (
          <>
            <p className="mr-auto font-mono text-[11px] text-muted-foreground" data-testid="edit-hint">
              Drag a header to move a panel: the middle of another panel swaps them, an edge splits it. Drag an edge to resize.
            </p>
            <button type="button" onClick={resetLayout} className={toolbarButton}>
              Reset layout
            </button>
            <button
              type="button"
              onClick={() => setEditRequested(false)}
              className={cn(toolbarButton, "border-foreground/60 text-foreground hover:border-foreground")}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
              Done
            </button>
          </>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  data-testid="window-chip"
                  className="inline-flex h-7 cursor-default items-center border border-border px-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  Window <span className="ml-1.5 text-foreground">{rangeLabel(range)}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[260px] rounded-none font-mono text-[11px] leading-snug">
                The time window for every panel. Change it with the range buttons on the index chart.
              </TooltipContent>
            </Tooltip>
            {breakpoint !== "flow" && (
              <button type="button" onClick={() => setEditRequested(true)} className={toolbarButton}>
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} />
                Arrange
              </button>
            )}
            <CustomizeSheet
              order={order}
              hidden={hidden}
              density={preferences.density}
              onToggle={togglePanel}
              onDensity={(density) => updatePreferences.mutate({ density })}
              onReset={resetLayout}
            />
          </>
        )}
      </div>

      <div style={DENSITY_VARS[preferences.density] ?? DENSITY_VARS.comfortable}>
        {breakpoint === "flow" ? (
          <PanelFrameContext.Provider value="flow">
            <div className="grid grid-cols-1 gap-3">{readingOrder(layout).map(render)}</div>
          </PanelFrameContext.Provider>
        ) : (
          <PanelFrameContext.Provider value="grid">
            <DashboardGrid layout={layout} editing={editing} onChange={saveGrid} renderPanel={render} />
          </PanelFrameContext.Provider>
        )}
      </div>

      <AppFooter />
    </AppLayout>
  );
};

export default Dashboard;
