import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { AuctionSale } from "@/lib/marketModel";
import { sortSales, type SaleSortKey, type SortDir } from "@/lib/comparables";
import { formatUsd } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

const PAGE = 25;

type Filter = "all" | "sold" | "bid_to";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All results" },
  { key: "sold", label: "Sold" },
  { key: "bid_to", label: "Bid to" },
];

/** Which way a column sorts on its first click: newest, latest year, highest price, lowest miles. */
const FIRST_DIR: Record<SaleSortKey, SortDir> = { date: "desc", year: "desc", price: "desc", mileage: "asc" };

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

const SortHeader = ({
  label,
  column,
  sort,
  onSort,
  align = "left",
}: {
  label: string;
  column: SaleSortKey;
  sort: { key: SaleSortKey; dir: SortDir };
  onSort: (key: SaleSortKey) => void;
  align?: "left" | "right";
}) => {
  const active = sort.key === column;
  const Icon = sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("h-10 px-3 font-medium", align === "right" ? "text-right" : "text-left")}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.08em] transition-colors hover:text-foreground",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        <Icon className={cn("h-3 w-3", active ? "opacity-100" : "opacity-0")} strokeWidth={1.5} aria-hidden />
      </button>
    </th>
  );
};

/**
 * Every priced result for the model in the last five years, newest first and
 * sortable by date, model year, mileage and price: the comparable-sales table
 * Classic.com and Hagerty's past-sales pages lead with. Bid-to results stay in
 * (a buyer reading comps wants to see where bidding stopped) but are labelled
 * apart and can be filtered out. Rows link to the listing on BaT.
 */
const ComparableSales = ({
  sales,
  fallbackName,
  complete,
}: {
  sales: AuctionSale[];
  /** "Porsche 993", for rows with no title. */
  fallbackName: string;
  /** False when the history read was capped, so older results are missing. */
  complete: boolean;
}) => {
  const [sort, setSort] = useState<{ key: SaleSortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const filtered = filter === "all" ? sales : sales.filter((s) => s.outcome === filter);
    return sortSales(filtered, sort.key, sort.dir);
  }, [sales, filter, sort]);

  const onSort = (key: SaleSortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: FIRST_DIR[key] }));
    setShown(PAGE);
  };

  const counts = useMemo(
    () => ({
      all: sales.length,
      sold: sales.filter((s) => s.outcome === "sold").length,
      bid_to: sales.filter((s) => s.outcome === "bid_to").length,
    }),
    [sales],
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter results" className="flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => {
                setFilter(f.key);
                setShown(PAGE);
              }}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs transition-colors",
                filter === f.key
                  ? "border-foreground/40 bg-secondary text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="font-mono tabular-nums text-muted-foreground">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          Last five years{complete ? "" : " (most recent results only)"} · mileage as listed by the seller
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Comparable sales for {fallbackName}, sortable by column</caption>
          <thead>
            <tr className="border-b border-border">
              <SortHeader label="Date" column="date" sort={sort} onSort={onSort} />
              <SortHeader label="Year" column="year" sort={sort} onSort={onSort} />
              <SortHeader label="Mileage" column="mileage" sort={sort} onSort={onSort} align="right" />
              <th scope="col" className="h-10 px-3 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Listing
              </th>
              <th scope="col" className="h-10 px-3 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Result
              </th>
              <SortHeader label="Price" column="price" sort={sort} onSort={onSort} align="right" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r) => {
              const name = r.title ?? `${r.year ?? ""} ${fallbackName}`.trim();
              return (
                <tr key={r.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover">
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">{formatDate(r.soldDate)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{r.year ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                    {r.mileage != null && r.mileage > 0 ? `${r.mileage.toLocaleString("en-US")} mi` : "—"}
                  </td>
                  <td className="max-w-[320px] truncate px-3 py-2.5 text-foreground">
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:text-highlight">
                        {name}
                      </a>
                    ) : (
                      name
                    )}
                  </td>
                  {/* Neutral type: a missed reserve is a status, not a price move. */}
                  <td className="px-3 py-2.5 text-muted-foreground">{r.outcome === "sold" ? "Sold" : "Bid to"}</td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">{formatUsd(r.soldPrice)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>
          Showing {Math.min(shown, rows.length).toLocaleString("en-US")} of {rows.length.toLocaleString("en-US")}
        </span>
        {shown < rows.length && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE * 2)}
            className="rounded-md border border-border px-2.5 py-1 text-xs text-foreground transition-colors hover:border-border-hover"
          >
            Show more
          </button>
        )}
      </div>
    </div>
  );
};

export default ComparableSales;
