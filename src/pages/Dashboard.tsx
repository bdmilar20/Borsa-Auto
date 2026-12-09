import type { CSSProperties } from "react";
import AppLayout from "@/components/layout/AppLayout";
import AppFooter from "@/components/layout/AppFooter";
import HeadlineIndex from "@/components/dashboard/HeadlineIndex";
import MarketMovers from "@/components/dashboard/MarketMovers";
import MarketIndexes from "@/components/dashboard/MarketIndexes";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import WatchlistPanel from "@/components/dashboard/WatchlistPanel";
import CustomizeSheet from "@/components/dashboard/CustomizeSheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePersistentState } from "@/lib/usePersistentState";
import { CHART_RANGES, RangeKey, isRangeKey, rangeLabel } from "@/lib/marketMetrics";
import { DEFAULT_PREFERENCES, usePreferences, useUpdatePreferences } from "@/lib/preferences";
import { DEFAULT_LAYOUT, PanelId, movePanel, reorderPanel, resolveOrder, toggleHidden, visiblePanels } from "@/lib/dashboardLayout";

/**
 * Grid placement per panel, by viewport width. 12 columns throughout.
 *
 *   < 1280   everything full width, one column
 *   1280+    index 8 / watchlist 4, then movers 7 / indexes 5, then the wide panels
 *   1920+    index 6 / watchlist 3 / indexes 3 in the first row; movers beside the heat map
 *   2560+    movers take the row alone; heat map and screener sit side by side (the
 *            screener scrolls inside a panel as tall as the heat map)
 *
 * The grid packs densely: when a panel does not fit the space left in a row, a
 * later, narrower one fills the gap. That is what lifts "indexes" into the first
 * row at 1920 without a second layout, and it keeps working when panels are
 * reordered or hidden. Class strings are written out whole so Tailwind sees them.
 */
const SPANS: Record<PanelId, string> = {
  index: "col-span-12 xl:col-span-8 min-[1920px]:col-span-6",
  watchlist: "col-span-12 xl:col-span-4 min-[1920px]:col-span-3",
  movers: "col-span-12 xl:col-span-7 min-[1920px]:col-span-6 min-[2560px]:col-span-12",
  indexes: "col-span-12 xl:col-span-5 min-[1920px]:col-span-3",
  heatmap: "col-span-12 min-[1920px]:col-span-6",
  screener: "col-span-12 min-[2560px]:col-span-6 min-[2560px]:max-h-[700px]",
};

/** Padding and row height for every panel; the density toggle swaps these two numbers. */
const DENSITY_VARS: Record<"comfortable" | "compact", CSSProperties> = {
  comfortable: { "--dash-pad": "16px", "--dash-row": "52px" } as CSSProperties,
  compact: { "--dash-pad": "10px", "--dash-row": "36px" } as CSSProperties,
};

/**
 * The dashboard owns one piece of state: the time window, set by the index
 * chart's range buttons. Every panel reads it, so the movers, the indexes, the
 * screener's change column and the heat map all measure the same thing.
 *
 * The window persists as the `defaultRange` preference (Supabase, or localStorage
 * until the migration is applied). Older builds kept it in `borsa.dashboard.range`;
 * that key is still written, and read when the preference is still at its default.
 */
const Dashboard = () => {
  const { preferences } = usePreferences();
  const updatePreferences = useUpdatePreferences();
  const [legacyRange, setLegacyRange] = usePersistentState<string>("borsa.dashboard.range", DEFAULT_PREFERENCES.defaultRange);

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
  const panels = visiblePanels(order, hidden);
  const saveLayout = (nextOrder: string[], nextHidden: string[]) =>
    updatePreferences.mutate({ layout: { order: nextOrder, hidden: nextHidden } });

  const render = (id: PanelId) => {
    const className = SPANS[id];
    switch (id) {
      case "index":
        return <HeadlineIndex key={id} range={range} onRangeChange={setRange} className={className} />;
      case "watchlist":
        return <WatchlistPanel key={id} range={range} className={className} />;
      case "movers":
        return <MarketMovers key={id} range={range} className={className} />;
      case "indexes":
        return <MarketIndexes key={id} range={range} className={className} />;
      case "heatmap":
        return <DashboardHeatMap key={id} range={range} className={className} />;
      case "screener":
        return <ScreenerTable key={id} range={range} onRangeChange={setRange} className={className} />;
    }
  };

  return (
    <AppLayout>
      <h1 className="sr-only">Dashboard</h1>
      <div className="mb-3 flex items-center justify-end gap-3">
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
        <CustomizeSheet
          order={order}
          hidden={hidden}
          density={preferences.density}
          onMove={(id, direction) => saveLayout(movePanel(order, id, direction), hidden)}
          onReorder={(from, to) => saveLayout(reorderPanel(order, from, to), hidden)}
          onToggle={(id) => saveLayout(resolveOrder(order), toggleHidden(hidden, id))}
          onDensity={(density) => updatePreferences.mutate({ density })}
          onReset={() => {
            updatePreferences.mutate({ layout: DEFAULT_LAYOUT, density: DEFAULT_PREFERENCES.density });
          }}
        />
      </div>

      <div
        className="grid grid-flow-dense grid-cols-12 gap-3 min-[1920px]:gap-4"
        style={DENSITY_VARS[preferences.density] ?? DENSITY_VARS.comfortable}
      >
        {panels.map(render)}
      </div>

      <AppFooter />
    </AppLayout>
  );
};

export default Dashboard;
