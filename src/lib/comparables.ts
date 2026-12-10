import type { AuctionSale } from "@/lib/marketModel";
import { quantile } from "@/lib/marketModel";

/**
 * The car page's comparable sales and price drivers, derived from the rows the
 * page already holds (`useModelSalesHistory`: priced sales, five years). Pure
 * functions, so the table, the mileage scatter and the model-year breakdown all
 * read one definition of "a sale".
 *
 * Classic.com's market pages show the same three views (sales history, model
 * year, mileage) and warn that mileage is seller-reported and unverified; BaT
 * mileage is the same, so the views here say so too.
 */

export type SaleSortKey = "date" | "year" | "mileage" | "price";
export type SortDir = "asc" | "desc";

const DAY_MS = 86_400_000;
/** Price drivers look at recent sales: five-year-old prices describe a different market. */
export const DRIVER_DAYS = 730;
/** Readings above this are typos or kilometres-as-miles, not a car's mileage. */
const MAX_PLAUSIBLE_MILES = 500_000;
/** A model year needs this many sales before its median means anything. */
export const MIN_YEAR_SALES = 3;

const sortValue = (s: AuctionSale, key: SaleSortKey): number | string | null => {
  switch (key) {
    case "date":
      return s.soldDate;
    case "year":
      return s.year;
    case "mileage":
      return s.mileage;
    case "price":
      return s.soldPrice;
  }
};

/**
 * Sorted copy. Rows missing the sort field go last in either direction, so
 * "lowest mileage first" never opens on a page of unknowns. Ties fall back to
 * newest first, which keeps the order stable between clicks.
 */
export function sortSales(sales: AuctionSale[], key: SaleSortKey, dir: SortDir): AuctionSale[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...sales].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va == null && vb == null) return b.soldDate.localeCompare(a.soldDate);
    if (va == null) return 1;
    if (vb == null) return -1;
    if (va < vb) return -sign;
    if (va > vb) return sign;
    return b.soldDate.localeCompare(a.soldDate);
  });
}

const cutoffDay = (now: number, days: number) => new Date(now - days * DAY_MS).toISOString().slice(0, 10);

/** Results from the last `DRIVER_DAYS`, both sold and bid-to. */
export const recentSales = (sales: AuctionSale[], now: number = Date.now()): AuctionSale[] => {
  const cutoff = cutoffDay(now, DRIVER_DAYS);
  return sales.filter((s) => s.soldDate >= cutoff);
};

export const hasPlausibleMileage = (s: AuctionSale): boolean =>
  s.mileage != null && s.mileage > 0 && s.mileage <= MAX_PLAUSIBLE_MILES;

export interface MileageBand {
  /** Inclusive lower and upper mileage of the band. */
  from: number;
  to: number;
  /** Midpoint of the band's sales, where its median is drawn. */
  mid: number;
  median: number;
  count: number;
}

/**
 * Median sold price by mileage band: the sold sales with a plausible reading,
 * split into `bands` groups of equal count (quantile bands, so a long tail of
 * high-mileage cars does not leave most bands empty). Fewer than
 * `bands * MIN_YEAR_SALES` sales returns no bands at all.
 */
export function mileageBands(sales: AuctionSale[], bands = 5): MileageBand[] {
  const sold = sales
    .filter((s) => s.outcome === "sold" && hasPlausibleMileage(s))
    .sort((a, b) => (a.mileage as number) - (b.mileage as number));
  if (sold.length < bands * MIN_YEAR_SALES) return [];
  const out: MileageBand[] = [];
  for (let i = 0; i < bands; i++) {
    const slice = sold.slice(Math.floor((i * sold.length) / bands), Math.floor(((i + 1) * sold.length) / bands));
    const miles = slice.map((s) => s.mileage as number);
    out.push({
      from: miles[0],
      to: miles[miles.length - 1],
      mid: quantile(miles, 0.5) as number,
      median: quantile(
        slice.map((s) => s.soldPrice),
        0.5,
      ) as number,
      count: slice.length,
    });
  }
  return out;
}

export interface YearRow {
  year: number;
  count: number;
  median: number;
  p25: number;
  p75: number;
}

/** Sold sales grouped by model year, oldest first, with the spread of each year's prices. */
export function yearBreakdown(sales: AuctionSale[]): YearRow[] {
  const byYear = new Map<number, number[]>();
  for (const s of sales) {
    if (s.outcome !== "sold" || s.year == null) continue;
    const list = byYear.get(s.year) ?? [];
    list.push(s.soldPrice);
    byYear.set(s.year, list);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, prices]) => ({
      year,
      count: prices.length,
      median: quantile(prices, 0.5) as number,
      p25: quantile(prices, 0.25) as number,
      p75: quantile(prices, 0.75) as number,
    }));
}

/**
 * A model-year breakdown is worth showing when at least two years each have
 * enough sales to compare; a one-year model, or one where every year is a
 * handful of cars, has nothing to break down.
 */
export const yearBreakdownSupported = (rows: YearRow[]): boolean =>
  rows.filter((r) => r.count >= MIN_YEAR_SALES).length >= 2;
