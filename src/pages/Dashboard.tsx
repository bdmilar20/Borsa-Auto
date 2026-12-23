import { useCallback, useMemo, useState, type CSSProperties } from "react";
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
import PanelMessage from "@/components/shared/PanelMessage";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { useWindowEvent } from "@/hooks/use-window-event";
import { CHART_RANGES, RangeKey, isRangeKey, rangeLabel } from "@/lib/marketMetrics";
import { DEFAULT_PREFERENCES, listChange, usePreferences, useUpdatePreferences } from "@/lib/preferences";
import { DEFAULT_LAYOUT, PanelId, resolveOrder, toggleHidden, visiblePanels } from "@/lib/dashboardLayout";
import { DEFAULT_GRIDS, readingOrder, sanitizeGrid, type GridBreakpoint, type GridLayout, type StoredGrids } from "@/lib/dashboardGrid";
import { useDashboardBreakpoint } from "@/lib/useDashboardBreakpoint";
import { cn } from "@/lib/utils";
import { useDocumentTitle } from "@/hooks/use-document-title";

const DENSITY_VARS: Record<"comfortable" | "compact", CSSProperties> = {
  comfortable: { "--dash-pad": "16px", "--dash-row": "52px" } as CSSProperties,
  compact: { "--dash-pad": "10px", "--dash-row": "36px" } as CSSProperties,
};

const toolbarButton =
  "inline-flex h-7 items-center gap-1.5 border border-border px-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const Dashboard = () => {
  useDocumentTitle("Dashboard");
  const { preferences, unavailable } = usePreferences();
  const updatePreferences = useUpdatePreferences();
  const [legacyRange, setLegacyRange] = usePersistentState<string>("borsa.dashboard.range", DEFAULT_PREFERENCES.defaultRange);
  const breakpoint = useDashboardBreakpoint();
  const [editRequested, setEditRequested] = useState(false);
  const editing = editRequested && breakpoint !== "flow";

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
  const visibleKey = visible.join();
  const storedLayout = stored[gridKey];
  const layout = useMemo(
    () => sanitizeGrid(storedLayout, visibleKey.split(",") as PanelId[], DEFAULT_GRIDS[gridKey]),
    [storedLayout, visibleKey, gridKey],
  );

  const saveGrid = useCallback(
    (next: GridLayout) =>
      updatePreferences.mutate(({ layout }) => ({
        layout: { ...layout, grid: { ...layout.grid, [gridKey]: next } },
      })),
    [gridKey, updatePreferences],
  );

  const togglePanel = (id: PanelId) => {
    const change = listChange(hidden, toggleHidden(hidden, id));
    updatePreferences.mutate(({ layout: { order, hidden, grid: stored = {} } }) => {
      const nextHidden = change(hidden);
      const nextVisible = visiblePanels(order, nextHidden);
      const grid: StoredGrids = {};
      for (const key of Object.keys(stored) as GridBreakpoint[]) {
        grid[key] = sanitizeGrid(stored[key], nextVisible, DEFAULT_GRIDS[key]);
      }
      return { layout: { order: resolveOrder(order), hidden: nextHidden, grid } };
    });
  };

  const resetLayout = () => updatePreferences.mutate({ layout: DEFAULT_LAYOUT, density: DEFAULT_PREFERENCES.density });

  useWindowEvent(
    "keydown",
    (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        setEditRequested(false);
      }
    },
    { enabled: editing },
  );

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

      {unavailable && <PanelMessage className="mb-3">Your settings are unavailable right now.</PanelMessage>}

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
