import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import CompareTray, { MAX_COMPARE } from "@/components/dashboard/CompareTray";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { toInterests, usePreferences } from "@/lib/preferences";
import { rankByRelevance } from "@/lib/relevance";
import { isChangeMeasurable, type MarketModel } from "@/lib/marketModel";
import { usePersistentState } from "@/lib/usePersistentState";
import { cn } from "@/lib/utils";
import { RangeKey, changeOver, monthsIn, sharedDomain, toPercentChange, windowOf, formatCount } from "@/lib/marketMetrics";
import ScreenerFilters from "./screener/ScreenerFilters";
import { PlainHeader, SortHeader } from "./screener/ScreenerHeaders";
import ScreenerRow from "./screener/ScreenerRow";
import {
  DEFAULT_PREFS,
  PAGE_SIZE,
  filterRows,
  sortPatch,
  sortRows,
  type ScreenerPrefs,
  type SortKey,
} from "./screener/screenerModel";

interface ScreenerTableProps {
  range: RangeKey;
  /** The compare dialog offers its own range chips; they drive the whole page. */
  onRangeChange: (next: RangeKey) => void;
  className?: string;
}

const ScreenerTable = ({ range, onRangeChange, className }: ScreenerTableProps) => {
  const frame = usePanelFrame();
  const navigate = useNavigate();
  const months = monthsIn(range);
  const [prefs, setPrefs] = usePersistentState<ScreenerPrefs>("borsa.screener.v2", DEFAULT_PREFS);
  // The text filter is deliberately not persisted: a query restored on a later
  // visit reads as an empty table rather than as a filter someone set.
  const [query, setQuery] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const { data: models = [], isLoading, isError } = useMarketModels();
  const { preferences } = usePreferences();
  // Position of each model in relevance order; built once per data/interest change.
  const relevanceRank = useMemo(() => {
    const rank = new Map<string, number>();
    rankByRelevance(models, toInterests(preferences)).forEach((m, i) => rank.set(m.id, i));
    return rank;
  }, [models, preferences]);
  const allMakes = useMemo(() => [...new Set(models.map((c) => c.make))].sort(), [models]);

  const update = (patch: Partial<ScreenerPrefs>) => setPrefs((prev) => ({ ...prev, ...patch }));

  // Change over the selected window, computed once per car per range; null
  // where too few sales sit at either end to quote one.
  const rows = useMemo(
    () =>
      models.map((car) => ({
        car,
        change: isChangeMeasurable(car, months) ? changeOver(car.priceHistory, months) : null,
      })),
    [models, months],
  );

  const filtered = useMemo(
    () => filterRows(rows, query, { makes: prefs.makes, price: prefs.price, direction: prefs.direction }),
    [rows, query, prefs.makes, prefs.price, prefs.direction],
  );

  const sorted = useMemo(
    () => sortRows(filtered, prefs.sortKey, prefs.sortAsc, relevanceRank),
    [filtered, prefs.sortKey, prefs.sortAsc, relevanceRank],
  );

  /**
   * One y-domain shared by every row's trend chart.
   *
   * The TREND column only means anything if the rows can be read against each
   * other. Each series is rebased to percent change from its own starting point
   * (so a $22k car and a $118k car are on the same axis), then all of them are
   * drawn against these common bounds. Without this, Recharts auto-fits each
   * chart to its own range and every row looks like the same swoop regardless
   * of whether it moved 1% or 40%.
   *
   * The bounds come from the rows actually rendered, so filtering down to a
   * quiet corner of the market re-scales the column to show its detail.
   */
  const shown = useMemo(() => sorted.slice(0, visible), [sorted, visible]);

  const trendDomain = useMemo(
    () => sharedDomain(shown.map(({ car }) => toPercentChange(windowOf(car.priceHistory, months)))),
    [shown, months],
  );

  const selectedCars = useMemo(
    () => compareIds.map((id) => models.find((c) => c.id === id)).filter(Boolean) as MarketModel[],
    [compareIds, models],
  );

  const toggleCompare = (id: string) =>
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= MAX_COMPARE
          ? prev
          : [...prev, id],
    );

  const handleSort = (key: SortKey) => update(sortPatch(prefs, key));

  const filtersActive =
    prefs.makes.length > 0 || prefs.price !== "any" || prefs.direction !== "all" || query !== "";

  const sortProps = { sortKey: prefs.sortKey, sortAsc: prefs.sortAsc, onSort: handleSort };
  const openCar = (id: string) => navigate(`/car/${id}`);

  return (
    <Panel
      id="screener-heading"
      title="MARKET SCREENER"
      className={className}
      meta={
        isLoading
          ? undefined
          : sorted.length === models.length
            ? `${formatCount(models.length)} model${models.length === 1 ? "" : "s"}`
            : `${formatCount(sorted.length)} of ${formatCount(models.length)} models`
      }
    >
      <div>
        <ScreenerFilters
          query={query}
          onQueryChange={setQuery}
          prefs={prefs}
          update={update}
          allMakes={allMakes}
          filtersActive={filtersActive}
          onReset={() => {
            setQuery("");
            update({ makes: [], price: "any", direction: "all" });
          }}
        />

        <table className="w-full text-sm">
          <thead>
            {/* Sticky: at the top of the panel when it scrolls inside a grid cell,
                under the 56px fixed nav when the page scrolls it. */}
            <tr className={cn("sticky z-10 border-b border-border bg-surface", frame === "grid" ? "top-0" : "top-14")}>
              {/* Both control columns are narrow on purpose: their contents are
                  hidden until hover, and wide empty columns leave the model
                  names floating a third of the way into the table. */}
              <th scope="col" className="hidden w-7 pl-3 pr-0 sm:table-cell" aria-label="Select for comparison" />
              <th scope="col" className="w-7 px-0" aria-label="Track" />
              <SortHeader {...sortProps} label="Make + Model" k="name" align="left" className="pl-2" />
              <PlainHeader align="left" className="hidden xl:table-cell">Segment</PlainHeader>
              <SortHeader {...sortProps} label="Avg Price" k="avgPrice" className="px-2 sm:px-4" />
              <SortHeader {...sortProps} label={`Chg ${range}`} k="change" className="px-2 sm:px-4" />
              <PlainHeader className="hidden lg:table-cell">Chg 3Y</PlainHeader>
              <SortHeader {...sortProps} label="Sales 12M" k="volume" className="hidden md:table-cell" />
              <PlainHeader className="hidden xl:table-cell">12M range</PlainHeader>
              <PlainHeader className="hidden min-[1440px]:table-cell">Last sale</PlainHeader>
              <PlainHeader className="hidden sm:table-cell">Trend</PlainHeader>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ car, change }) => {
              const selected = compareIds.includes(car.id);
              return (
                <ScreenerRow
                  key={car.id}
                  car={car}
                  change={change}
                  months={months}
                  trendDomain={trendDomain}
                  selected={selected}
                  atCapacity={compareIds.length >= MAX_COMPARE && !selected}
                  comparing={compareIds.length > 0}
                  onToggleCompare={toggleCompare}
                  onOpen={openCar}
                />
              );
            })}
          </tbody>
        </table>

        {sorted.length > visible && (
          <div className="border-t border-border px-4 py-3 text-center">
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE_SIZE)}
              className="rounded-none px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Show {Math.min(PAGE_SIZE, sorted.length - visible)} more of{" "}
              {formatCount(sorted.length - visible)}
            </button>
          </div>
        )}

        {isLoading && <PanelMessage busy className="m-3">Loading market data…</PanelMessage>}
        {isError && <PanelMessage className="m-3">Market data is unavailable right now.</PanelMessage>}

        {!isLoading && !isError && models.length === 0 && (
          <PanelMessage className="m-3">No auction results have been loaded yet.</PanelMessage>
        )}

        {models.length > 0 && sorted.length === 0 && (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-foreground">No models match those filters.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Widen the price band or clear the make selection to see the rest of the market.
            </p>
          </div>
        )}
      </div>

      <CompareTray
        selected={selectedCars}
        range={range}
        onRangeChange={onRangeChange}
        onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onClear={() => setCompareIds([])}
      />
    </Panel>
  );
};

export default ScreenerTable;
