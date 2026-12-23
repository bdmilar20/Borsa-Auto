import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import CompareTray, { MAX_COMPARE } from "@/components/dashboard/CompareTray";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { toInterests, usePreferences } from "@/lib/preferences";
import { rankByRelevance } from "@/lib/relevance";
import { quotedChange, type MarketModel } from "@/lib/marketModel";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { cn } from "@/lib/utils";
import { RangeKey, monthsIn, sharedDomain, toPercentChange, windowOf, formatCount } from "@/lib/marketMetrics";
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
  onRangeChange: (next: RangeKey) => void;
  className?: string;
}

const ScreenerTable = ({ range, onRangeChange, className }: ScreenerTableProps) => {
  const frame = usePanelFrame();
  const navigate = useNavigate();
  const months = monthsIn(range);
  const [prefs, setPrefs] = usePersistentState<ScreenerPrefs>("borsa.screener.v2", DEFAULT_PREFS);
  const [query, setQuery] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const { data: models = [], isLoading, isLoadingError } = useMarketModels();
  const { preferences } = usePreferences();
  const relevanceRank = useMemo(() => {
    const rank = new Map<string, number>();
    rankByRelevance(models, toInterests(preferences)).forEach((m, i) => rank.set(m.id, i));
    return rank;
  }, [models, preferences]);
  const allMakes = useMemo(() => [...new Set(models.map((c) => c.make))].sort(), [models]);

  const update = (patch: Partial<ScreenerPrefs>) => setPrefs((prev) => ({ ...prev, ...patch }));

  const rows = useMemo(
    () =>
      models.map((car) => ({
        car,
        change: quotedChange(car, months),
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
        isLoading || isLoadingError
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
            <tr className={cn("sticky z-10 border-b border-border bg-surface", frame === "grid" ? "top-0" : "top-14")}>
              <th scope="col" className="hidden w-7 pl-3 pr-0 sm:table-cell" aria-label="Select for comparison" />
              <th scope="col" className="w-7 px-0" aria-label="Track" />
              <SortHeader {...sortProps} label="Make + Model" k="name" align="left" className="pl-2" />
              <PlainHeader align="left" className="hidden xl:table-cell">Segment</PlainHeader>
              <SortHeader {...sortProps} label="Median" k="avgPrice" className="px-2 sm:px-4" />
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
        {isLoadingError && <PanelMessage className="m-3">Market data is unavailable right now.</PanelMessage>}

        {!isLoading && !isLoadingError && models.length === 0 && (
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
