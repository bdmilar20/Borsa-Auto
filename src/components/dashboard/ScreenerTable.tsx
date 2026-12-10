import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import CarIdentity from "@/components/dashboard/CarIdentity";
import WatchStar from "@/components/shared/WatchStar";
import CompareTray, { MAX_COMPARE } from "@/components/dashboard/CompareTray";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { toInterests, usePreferences } from "@/lib/preferences";
import { rankByRelevance } from "@/lib/relevance";
import { segmentOf } from "@/lib/carContext";
import type { MarketModel } from "@/lib/marketModel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePersistentState } from "@/lib/usePersistentState";
import { cn } from "@/lib/utils";
import {
  RangeKey,
  changeOver,
  formatUsd,
  formatUsdCompact,
  monthsIn,
  sharedDomain,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

type SortKey = "relevance" | "name" | "avgPrice" | "change" | "volume";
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
  // Relevance, not change: raw change puts the thinnest markets first. See relevance.ts.
  sortKey: "relevance",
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
      "inline-flex items-center gap-1 rounded-none px-2 py-1 text-xs transition-colors duration-150",
      active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
    )}
  >
    {label}
    <ChevronDown className="h-3 w-3 opacity-60" />
  </span>
);


const THREE_YEARS = 36;

/** Plain label headers (the sortable ones use SortHeader). Never wrap. */
const PlainHeader = ({ children, align = "right", className }: { children: string; align?: "left" | "right"; className?: string }) => (
  <th
    scope="col"
    className={cn(
      "h-8 whitespace-nowrap px-4 text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground",
      align === "right" ? "text-right" : "text-left",
      className,
    )}
  >
    {children}
  </th>
);

/**
 * Low-to-high of the last 12 months of monthly prices, with a tick where the
 * model trades now. Neutral on purpose: position within a range is not a change,
 * so green and red stay out of it.
 */
const RangeBar = ({ history }: { history: number[] }) => {
  const year = windowOf(history, 12);
  if (year.length < 2) return <span className="text-muted-foreground">—</span>;
  const low = Math.min(...year);
  const high = Math.max(...year);
  const now = year[year.length - 1];
  const pos = high > low ? ((now - low) / (high - low)) * 100 : 50;
  return (
    <div
      className="flex items-center justify-end gap-2 font-mono text-[11px] tabular-nums text-muted-foreground"
      title={`12-month range: ${formatUsd(low)} to ${formatUsd(high)}; now ${formatUsd(now)}`}
    >
      <span className="w-[42px] text-right">{formatUsdCompact(low)}</span>
      <span aria-hidden className="relative h-px w-[72px] bg-border-hover">
        <span
          className="absolute top-1/2 h-2.5 w-[3px] -translate-x-1/2 -translate-y-1/2 bg-foreground"
          style={{ left: `${pos}%` }}
        />
      </span>
      <span className="w-[42px] text-left">{formatUsdCompact(high)}</span>
    </div>
  );
};

const SALE_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatSaleDate = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : SALE_DATE.format(d);
};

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
        case "relevance":
          // Rank 0 is best, so "descending" (the default) means ascending rank.
          return -dir * ((relevanceRank.get(a.car.id) ?? 0) - (relevanceRank.get(b.car.id) ?? 0));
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
  }, [filtered, prefs.sortKey, prefs.sortAsc, relevanceRank]);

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
      // `group` sits on the cell, not the button: hovering anywhere in the
      // header cell reveals the caret. On the button it required hovering the
      // label's own glyphs, which is why the columns did not read as sortable.
      <th
        scope="col"
        aria-sort={active ? (prefs.sortAsc ? "ascending" : "descending") : "none"}
        className={cn(
          "group h-8 cursor-pointer select-none whitespace-nowrap px-4 text-[10.5px] font-medium uppercase tracking-[0.1em]",
          align === "right" ? "text-right" : "text-left",
          className,
        )}
        onClick={() => handleSort(k)}
      >
        <button
          type="button"
          title={`Sort by ${label}`}
          className={cn(
            "inline-flex items-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
          )}
        >
          {label}
          {/* Only the sorted column carries a caret at rest. Fifteen permanent
              sort icons is chrome pretending to be information; a caret that
              appears under the cursor tells you the column sorts without it. */}
          <span
            aria-hidden
            className={cn(
              "text-[9px] leading-none transition-opacity duration-150",
              active ? "opacity-100" : "opacity-0 group-hover:opacity-60",
            )}
          >
            {active && prefs.sortAsc ? "▲" : "▼"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <Panel
      id="screener-heading"
      title="MARKET SCREENER"
      className={className}
      meta={
        isLoading
          ? undefined
          : sorted.length === models.length
            ? `${models.length.toLocaleString("en-US")} model${models.length === 1 ? "" : "s"}`
            : `${sorted.length.toLocaleString("en-US")} of ${models.length.toLocaleString("en-US")} models`
      }
    >
      <div>
        {/* Filter bar, attached to the table rather than floating above it so the
            two read as one instrument. */}
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-[var(--dash-pad)] py-2">
          <div className="relative mr-1 flex min-w-[11rem] items-center">
            <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter models"
              aria-label="Filter models by name"
              className="h-7 w-full rounded-none bg-transparent pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <Popover>
            <PopoverTrigger className="focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-none">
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
                      className="flex w-full items-center gap-2.5 rounded-none px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-surface-hover"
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
            <PopoverTrigger className="focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-none">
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
                    "flex w-full items-center justify-between rounded-none px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover",
                    prefs.price === band.key ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {band.label}
                  {prefs.price === band.key && <Check className="h-3 w-3" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={() => update({ sortKey: "relevance", sortAsc: false })}
            aria-pressed={prefs.sortKey === "relevance"}
            title="Rank by how actively a model trades and how recently, boosted for the makes and eras you follow"
            className={cn(
              "rounded-none px-2 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              prefs.sortKey === "relevance" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Relevance
          </button>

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
                  "rounded-none px-2 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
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
              className="ml-auto rounded-none px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Reset
            </button>
          )}
        </div>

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
              <SortHeader label="Make + Model" k="name" align="left" className="pl-2" />
              <PlainHeader align="left" className="hidden xl:table-cell">Segment</PlainHeader>
              <SortHeader label="Avg Price" k="avgPrice" className="px-2 sm:px-4" />
              <SortHeader label={`Chg ${range}`} k="change" className="px-2 sm:px-4" />
              <PlainHeader className="hidden lg:table-cell">Chg 3Y</PlainHeader>
              <SortHeader label="Sales 12M" k="volume" className="hidden md:table-cell" />
              <PlainHeader className="hidden xl:table-cell">12M range</PlainHeader>
              <PlainHeader className="hidden min-[1440px]:table-cell">Last sale</PlainHeader>
              <PlainHeader className="hidden sm:table-cell">Trend</PlainHeader>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ car, change }) => {
              const selected = compareIds.includes(car.id);
              const atCapacity = compareIds.length >= MAX_COMPARE && !selected;
              const label = `${car.make} ${car.model}`;
              return (
                // A real row with a real link in it: `role="link"` on the <tr> took
                // the row out of the table for screen readers and nested the
                // compare and track buttons inside a link. The row click stays
                // as a mouse shortcut; the name link is the keyboard path.
                <tr
                  key={car.id}
                  onClick={() => navigate(`/car/${car.id}`)}
                  className={cn(
                    "group h-[var(--dash-row)] cursor-pointer border-b border-border transition-colors duration-150 last:border-0",
                    "hover:bg-surface-hover focus-within:bg-surface-hover",
                    selected && "bg-surface",
                  )}
                >
                  <td className="hidden pl-3 pr-0 sm:table-cell">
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
                          : "border-muted-foreground hover:border-foreground",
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
                  <td className="w-full max-w-0 py-1.5 pl-2 pr-2 sm:pr-4 xl:w-[26%]">
                    <Link
                      to={`/car/${car.id}`}
                      onClick={(event) => event.stopPropagation()}
                      className="block min-w-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <CarIdentity car={car} />
                    </Link>
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground xl:table-cell">
                    {segmentOf(car)}
                  </td>
                  {/* Figures right-align so their digits line up column-wise —
                      left-aligned prices of different lengths cannot be scanned. */}
                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[13px] font-medium tabular-nums text-foreground sm:px-4">
                    {formatUsd(car.avgPrice)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[13px] tabular-nums sm:px-4">
                    <DeltaBadge value={change} />
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-1.5 text-right font-mono text-[13px] tabular-nums lg:table-cell">
                    {car.priceHistory.length > THREE_YEARS ? (
                      <DeltaBadge value={changeOver(car.priceHistory, THREE_YEARS)} showArrow={false} />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="hidden px-4 py-1.5 text-right font-mono text-[13px] tabular-nums text-muted-foreground md:table-cell">
                    {car.auctionVolume.toLocaleString("en-US")}
                  </td>
                  <td className="hidden px-4 py-1.5 xl:table-cell">
                    <RangeBar history={car.priceHistory} />
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-1.5 text-right font-mono text-[12px] tabular-nums text-muted-foreground min-[1440px]:table-cell">
                    {formatSaleDate(car.lastSaleDate)}
                  </td>
                  <td className="hidden py-1.5 pl-4 pr-4 sm:table-cell">
                    <div className="flex justify-end">
                      <Sparkline
                        data={toPercentChange(windowOf(car.priceHistory, months))}
                        positive={change >= 0}
                        width={72}
                        height={24}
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
              className="rounded-none px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
    </Panel>
  );
};

export default ScreenerTable;
