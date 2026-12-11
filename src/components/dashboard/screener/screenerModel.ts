import type { MarketModel } from "@/lib/marketModel";

export type SortKey = "relevance" | "name" | "avgPrice" | "change" | "volume";
export type PriceBand = "any" | "under50" | "50to100" | "over100";
export type Direction = "all" | "up" | "down";

export interface ScreenerPrefs {
  sortKey: SortKey;
  sortAsc: boolean;
  makes: string[];
  price: PriceBand;
  direction: Direction;
}

/**
 * A model with its change over the selected window, computed once per range;
 * null when the window's endpoints rest on too few sales to quote one
 * (`isChangeMeasurable`).
 */
export interface ScreenerRow {
  car: MarketModel;
  change: number | null;
}

export const DEFAULT_PREFS: ScreenerPrefs = {
  // Relevance, not change: raw change puts the thinnest markets first. See relevance.ts.
  sortKey: "relevance",
  sortAsc: false,
  makes: [],
  price: "any",
  direction: "all",
};

export const PRICE_BANDS: { key: PriceBand; label: string; test: (v: number) => boolean }[] = [
  { key: "any", label: "Any price", test: () => true },
  { key: "under50", label: "Under $50k", test: (v) => v < 50_000 },
  { key: "50to100", label: "$50k – $100k", test: (v) => v >= 50_000 && v <= 100_000 },
  { key: "over100", label: "Over $100k", test: (v) => v > 100_000 },
];

export const DIRECTIONS: [Direction, string][] = [
  ["all", "All"],
  ["up", "Gainers"],
  ["down", "Decliners"],
];

/**
 * Rows rendered per step. Every row draws a chart, and the full market is a few
 * thousand models — rendering them all at once locks the page.
 */
export const PAGE_SIZE = 50;

/** Months in the Chg 3Y column's window. */
export const THREE_YEARS = 36;

/** Rows passing the text query and the persisted make, price and direction filters. */
export const filterRows = (
  rows: ScreenerRow[],
  query: string,
  prefs: Pick<ScreenerPrefs, "makes" | "price" | "direction">,
): ScreenerRow[] => {
  const q = query.trim().toLowerCase();
  const band = PRICE_BANDS.find((b) => b.key === prefs.price) ?? PRICE_BANDS[0];
  return rows.filter(({ car, change }) => {
    if (q && !`${car.make} ${car.model}`.toLowerCase().includes(q)) return false;
    if (prefs.makes.length > 0 && !prefs.makes.includes(car.make)) return false;
    if (!band.test(car.avgPrice)) return false;
    // A change too thin to quote is neither a gain nor a decline.
    if (prefs.direction === "up" && (change === null || change < 0)) return false;
    if (prefs.direction === "down" && (change === null || change >= 0)) return false;
    return true;
  });
};

const rankOf = (rank: Map<string, number>, id: string): number => rank.get(id) ?? rank.size;

/** A sorted copy; `relevanceRank` maps model id to its position in relevance order. */
export const sortRows = (
  rows: ScreenerRow[],
  sortKey: SortKey,
  sortAsc: boolean,
  relevanceRank: Map<string, number>,
): ScreenerRow[] => {
  const dir = sortAsc ? 1 : -1;
  return [...rows].sort((a, b) => {
    switch (sortKey) {
      case "relevance":
        // Rank 0 is best, so "descending" (the default) means ascending rank.
        // Models the ranking leaves out (motorcycles, trailers: `keep` in
        // relevance.ts) rank after every ranked one, not level with the best.
        return -dir * (rankOf(relevanceRank, a.car.id) - rankOf(relevanceRank, b.car.id));
      case "name":
        return dir * `${a.car.make} ${a.car.model}`.localeCompare(`${b.car.make} ${b.car.model}`);
      case "avgPrice":
        return dir * (a.car.avgPrice - b.car.avgPrice);
      case "volume":
        return dir * (a.car.auctionVolume - b.car.auctionVolume);
      default:
        // Unquoted changes sort last in either direction.
        if (a.change === null || b.change === null) return (a.change === null ? 1 : 0) - (b.change === null ? 1 : 0);
        return dir * (a.change - b.change);
    }
  });
};

/** The prefs patch for a click on a sortable column header. */
export const sortPatch = (prefs: ScreenerPrefs, key: SortKey): Partial<ScreenerPrefs> =>
  prefs.sortKey === key
    ? { sortAsc: !prefs.sortAsc }
    // A new column starts descending, except names, which read wrong
    // reversed — nobody wants a model list starting at Z.
    : { sortKey: key, sortAsc: key === "name" };
