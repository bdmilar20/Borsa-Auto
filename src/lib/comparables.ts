import type { AuctionSale } from "@/lib/marketModel";
import { quantile } from "@/lib/marketModel";


export type SaleSortKey = "date" | "year" | "mileage" | "price";
export type SortDir = "asc" | "desc";

const DAY_MS = 86_400_000;
export const DRIVER_DAYS = 730;
const MAX_PLAUSIBLE_MILES = 500_000;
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

export const recentSales = (sales: AuctionSale[], now: number = Date.now()): AuctionSale[] => {
  const cutoff = cutoffDay(now, DRIVER_DAYS);
  return sales.filter((s) => s.soldDate >= cutoff);
};

export const hasPlausibleMileage = (s: AuctionSale): boolean =>
  s.mileage != null && s.mileage > 0 && s.mileage <= MAX_PLAUSIBLE_MILES;

export interface MileageBand {
  from: number;
  to: number;
  mid: number;
  median: number;
  count: number;
}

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

export const yearBreakdownSupported = (rows: YearRow[]): boolean =>
  rows.filter((r) => r.count >= MIN_YEAR_SALES).length >= 2;
