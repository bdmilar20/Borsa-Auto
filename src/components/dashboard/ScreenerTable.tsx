import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import WatchStar from "@/components/shared/WatchStar";
import CompareTray, { MAX_COMPARE } from "@/components/dashboard/CompareTray";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import type { MarketModel } from "@/lib/marketModel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePersistentState } from "@/lib/usePersistentState";
import { cn } from "@/lib/utils";
import {
  RangeKey,
  changeOver,
  formatUsd,
  monthsIn,
  sharedDomain,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

type SortKey = "name" | "avgPrice" | "change" | "volume";
type PriceBand = "any" | "under50" | "50to100" | "over100";
type Direction = "all" | "up" | "down";

interface ScreenerPrefs {
  sortKey: SortKey;
  sortAsc: boolean;
  makes: string[];
  price: PriceBand;
  direction: Direction;
}

const DEFAULT_PREFS: ScreenerPrefs = {
  sortKey: "change",
  sortAsc: false,
  makes: [],
  price: "any",
  direction: "all",
};

const PRICE_BANDS: { key: PriceBand; label: string; test: (v: number) => boolean }[] = [
  { key: "any", label: "Any price", test: () => true },
  { key: "under50", label: "Under $50k", test: (v) => v < 50_000 },
  { key: "50to100", label: "$50k – $100k", test: (v) => v >= 50_000 && v <= 100_000 },
  { key: "over100", label: "Over $100k", test: (v) => v > 100_000 },
];

/**
 * Rows rendered per step. Every row draws a chart, and the full market is a few
 * thousand models — rendering them all at once locks the page.
 */
const PAGE_SIZE = 50;

/** Quiet popover trigger — plain text that darkens when a filter is active. */
const FilterButton = ({ label, active }: { label: string; active: boolean }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors duration-150",
      active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
    )}
  >
    {label}
    <ChevronDown className="h-3 w-3 opacity-60" />
  </span>
);

interface ScreenerTableProps {
  range: RangeKey;
  /** The compare dialog offers its own range chips; they drive the whole page. */
  onRangeChange: (next: RangeKey) => void;
}

const ScreenerTable = ({ range, onRangeChange }: ScreenerTableProps) => {
  const navigate = useNavigate();
  const months = monthsIn(range);
  const [prefs, setPrefs] = usePersistentState<ScreenerPrefs>("borsa.screener.v1", DEFAULT_PREFS);
  // The text filter is deliberately not persisted: a query restored on a later
  // visit reads as an empty table rather than as a filter someone set.
  const [query, setQuery] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const { data: models = [], isLoading, isError } = useMarketModels();
  const allMakes = useMemo(() => [...new Set(models.map((c) => c.make))].sort(), [models]);

  const update = (patch: Partial<ScreenerPrefs>) => setPrefs((prev) => ({ ...prev, ...patch }));

  // Change over the selected window, computed once per car per range.
  const rows = useMemo(
    () => models.map((car) => ({ car, change: changeOver(car.priceHistory, months) })),
    [models, months],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const band = PRICE_BANDS.find((b) => b.key === prefs.price) ?? PRICE_BANDS[0];
    return rows.filter(({ car, change }) => {
      if (q && !`${car.make} ${car.model}`.toLowerCase().includes(q)) return false;
      if (prefs.makes.length > 0 && !prefs.makes.includes(car.make)) return false;
      if (!band.test(car.avgPrice)) return false;
      if (prefs.direction === "up" && change < 0) return false;
      if (prefs.direction === "down" && change >= 0) return false;
      return true;
    });
  }, [rows, query, prefs.makes, prefs.price, prefs.direction]);

  const sorted = useMemo(() => {
    const dir = prefs.sortAsc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (prefs.sortKey) {
        case "name":
          return dir * `${a.car.make} ${a.car.model}`.localeCompare(`${b.car.make} ${b.car.model}`);
        case "avgPrice":
          return dir * (a.car.avgPrice - b.car.avgPrice);
        case "volume":
          return dir * (a.car.auctionVolume - b.car.auctionVolume);
        default:
          return dir * (a.change - b.change);
      }
    });
  }, [filtered, prefs.sortKey, prefs.sortAsc]);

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

  // "Trending" goes to the three strongest movers in the current view rather
  // than to a hardcoded list of three car ids, which is what it used to be.
  const trendingIds = useMemo(
    () =>
      new Set(
        [...filtered]
          .sort((a, b) => b.change - a.change)
          .slice(0, 3)
          .filter(({ change }) => change > 0)
          .map(({ car }) => car.id),
      ),
    [filtered],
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

  const handleSort = (key: SortKey) =>
    update(
      prefs.sortKey === key
        ? { sortAsc: !prefs.sortAsc }
        // A new column starts descending, except names, which read wrong
        // reversed — nobody wants a model list starting at Z.
        : { sortKey: key, sortAsc: key === "name" },
    );

  const filtersActive =
    prefs.makes.length > 0 || prefs.price !== "any" || prefs.direction !== "all" || query !== "";

  const SortHeader = ({
    label,
    k,
    align = "right",
    className,
  }: {
    label: string;
    k: SortKey;
    align?: "left" | "right";
    className?: string;
  }) => {
    const active = prefs.sortKey === k;
    return (
      <th
        scope="col"
        aria-sort={active ? (prefs.sortAsc ? "ascending" : "descending") : "none"}
        className={cn(
          "h-9 select-none px-4 text-[11px] font-medium uppercase tracking-[0.08em]",
          align === "right" ? "text-right" : "text-left",
          className,
        )}
      >
        <button
          type="button"
          onClick={() => handleSort(k)}
          className={cn(
            "group inline-flex items-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
          {/* Only the sorted column carries a caret. Fifteen permanent
              sort icons is chrome pretending to be information. */}
          <span
            aria-hidden
            className={cn(
              "text-[9px] leading-none transition-opacity duration-150",
              active ? "opacity-100" : "opacity-0 group-hover:opacity-50",
            )}
          >
            {active && prefs.sortAsc ? "▲" : "▼"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <section aria-labelledby="screener-heading" className="mt-10">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="screener-heading">MARKET SCREENER</SectionLabel>
        <p className="text-[11px] tabular-nums text-muted-foreground">
          {isLoading
            ? ""
            : sorted.length === models.length
              ? `${models.length.toLocaleString("en-US")} model${models.length === 1 ? "" : "s"}`
              : `${sorted.length.toLocaleString("en-US")} of ${models.length.toLocaleString("en-US")} models`}
        </p>
      </div>

      <div className="rounded-xl border border-border">
        {/* Filter bar, attached to the table rather than floating above it so the
            two read as one instrument. */}
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-3 py-2">
          <div className="relative mr-1 flex min-w-[11rem] items-center">
            <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter models"
              aria-label="Filter models by name"
              className="h-7 w-full rounded-md bg-transparent pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <Popover>
            <PopoverTrigger className="focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md">
              <FilterButton
                label={prefs.makes.length ? `Make · ${prefs.makes.length}` : "Make"}
                active={prefs.makes.length > 0}
              />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 border-border bg-popover p-1">
              <div className="max-h-72 overflow-y-auto">
                {allMakes.map((make) => {
                  const on = prefs.makes.includes(make);
                  return (
                    <button
                      key={make}
                      type="button"
                      onClick={() =>
                        update({
                          makes: on
                            ? prefs.makes.filter((m) => m !== make)
                            : [...prefs.makes, make],
                        })
                      }
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-surface-hover"
                    >
                      <span
                        className={cn(
                          "flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border",
                          on ? "border-foreground bg-foreground" : "border-border-hover",
                        )}
                      >
                        {on && <Check className="h-2.5 w-2.5 text-background" strokeWidth={3} />}
                      </span>
                      {make}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger className="focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md">
              <FilterButton
                label={PRICE_BANDS.find((b) => b.key === prefs.price)?.label ?? "Any price"}
                active={prefs.price !== "any"}
              />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-44 border-border bg-popover p-1">
              {PRICE_BANDS.map((band) => (
                <button
                  key={band.key}
                  type="button"
                  onClick={() => update({ price: band.key })}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover",
                    prefs.price === band.key ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {band.label}
                  {prefs.price === band.key && <Check className="h-3 w-3" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <div role="group" aria-label="Direction" className="ml-1 flex items-center gap-0.5">
            {(
              [
                ["all", "All"],
                ["up", "Gainers"],
                ["down", "Decliners"],
              ] as [Direction, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => update({ direction: key })}
                aria-pressed={prefs.direction === key}
                className={cn(
                  "rounded-md px-2 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  prefs.direction === key
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Only offered once there is something to reset. */}
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                update({ makes: [], price: "any", direction: "all" });
              }}
              className="ml-auto rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Reset
            </button>
          )}
        </div>

        <table className="w-full text-sm">
          <thead>
            {/* Sticky under the 56px fixed nav — a fifteen-row screener scrolls
                past its own headers otherwise. */}
            <tr className="sticky top-14 z-10 border-b border-border bg-surface">
              {/* Both control columns are narrow on purpose: their contents are
                  hidden until hover, and wide empty columns leave the model
                  names floating a third of the way into the table. */}
              <th scope="col" className="w-7 pl-3 pr-0" aria-label="Select for comparison" />
              <th scope="col" className="w-7 px-0" aria-label="Track" />
              <SortHeader label="Make + Model" k="name" align="left" className="pl-2" />
              <th
                scope="col"
                className="h-9 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground"
              >
                Years
              </th>
              <SortHeader label="Avg Price" k="avgPrice" />
              <SortHeader label={`Change ${range}`} k="change" />
              <SortHeader label="Volume" k="volume" />
              <th
                scope="col"
                className="h-9 px-4 text-right text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground"
              >
                Trend
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ car, change }) => {
              const selected = compareIds.includes(car.id);
              const atCapacity = compareIds.length >= MAX_COMPARE && !selected;
              const label = `${car.make} ${car.model}`;
              return (
                <tr
                  key={car.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`${label}, ${formatUsd(car.avgPrice)}`}
                  onClick={() => navigate(`/car/${car.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      navigate(`/car/${car.id}`);
                    }
                  }}
                  className={cn(
                    "group cursor-pointer border-b border-border transition-colors duration-150 last:border-0",
                    "hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none",
                    selected && "bg-surface",
                  )}
                >
                  <td className="pl-3 pr-0">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      aria-label={`Compare ${label}`}
                      disabled={atCapacity}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleCompare(car.id);
                      }}
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-[3px] border transition-all duration-150",
                        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                        selected
                          ? "border-foreground bg-foreground"
                          : "border-border-hover hover:border-foreground",
                        // Hidden until the row is hovered, unless something is
                        // already selected — mid-comparison the checkboxes are
                        // the interface and hiding them would be hostile.
                        !selected &&
                          compareIds.length === 0 &&
                          "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                        atCapacity && "cursor-not-allowed opacity-25",
                      )}
                    >
                      {selected && <Check className="h-3 w-3 text-background" strokeWidth={3} />}
                    </button>
                  </td>
                  <td className="px-0">
                    <WatchStar carId={car.id} label={label} revealOnHover />
                  </td>
                  <td className="py-3 pl-2 pr-4">
                    <span className="font-medium text-foreground">{label}</span>
                    {trendingIds.has(car.id) && (
                      <span className="ml-2 text-[11px] text-highlight">Trending</span>
                    )}
                    {change < 0 && <span className="ml-2 text-[11px] text-muted-foreground">Cooling</span>}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {car.yearStart}–{car.yearEnd}
                  </td>
                  {/* Figures right-align so their digits line up column-wise —
                      left-aligned prices of different lengths cannot be scanned. */}
                  <td className="px-4 py-3 text-right tabular-nums text-foreground">
                    {formatUsd(car.avgPrice)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DeltaBadge value={change} className="text-[13px]" />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {car.auctionVolume}
                  </td>
                  <td className="py-3 pl-4 pr-4">
                    <div className="flex justify-end">
                      <Sparkline
                        data={toPercentChange(windowOf(car.priceHistory, months))}
                        positive={change >= 0}
                        width={72}
                        height={26}
                        domain={trendDomain}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {sorted.length > visible && (
          <div className="border-t border-border px-4 py-3 text-center">
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE_SIZE)}
              className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Show {Math.min(PAGE_SIZE, sorted.length - visible)} more of{" "}
              {(sorted.length - visible).toLocaleString("en-US")}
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
    </section>
  );
};

export default ScreenerTable;
