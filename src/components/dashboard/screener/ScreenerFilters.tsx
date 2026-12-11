import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { DIRECTIONS, PRICE_BANDS, type ScreenerPrefs } from "./screenerModel";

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

interface ScreenerFiltersProps {
  query: string;
  onQueryChange: (query: string) => void;
  prefs: ScreenerPrefs;
  update: (patch: Partial<ScreenerPrefs>) => void;
  allMakes: string[];
  filtersActive: boolean;
  onReset: () => void;
}

/**
 * Filter bar, attached to the table rather than floating above it so the two
 * read as one instrument.
 */
const ScreenerFilters = ({ query, onQueryChange, prefs, update, allMakes, filtersActive, onReset }: ScreenerFiltersProps) => (
  <div className="flex flex-wrap items-center gap-1 border-b border-border px-[var(--dash-pad)] py-2">
    <div className="relative mr-1 flex min-w-[11rem] items-center">
      <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-muted-foreground" />
      <input
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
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
      {DIRECTIONS.map(([key, label]) => (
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
        onClick={onReset}
        className="ml-auto rounded-none px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        Reset
      </button>
    )}
  </div>
);

export default ScreenerFilters;
