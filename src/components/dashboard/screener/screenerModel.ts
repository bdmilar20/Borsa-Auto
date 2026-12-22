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

export interface ScreenerRow {
  car: MarketModel;
  change: number | null;
}

export const DEFAULT_PREFS: ScreenerPrefs = {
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

export const PAGE_SIZE = 50;

export const THREE_YEARS = 36;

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
    if (prefs.direction === "up" && (change === null || change < 0)) return false;
    if (prefs.direction === "down" && (change === null || change >= 0)) return false;
    return true;
  });
};

const rankOf = (rank: Map<string, number>, id: string): number => rank.get(id) ?? rank.size;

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
        return -dir * (rankOf(relevanceRank, a.car.id) - rankOf(relevanceRank, b.car.id));
      case "name":
        return dir * `${a.car.make} ${a.car.model}`.localeCompare(`${b.car.make} ${b.car.model}`);
      case "avgPrice":
        return dir * (a.car.avgPrice - b.car.avgPrice);
      case "volume":
        return dir * (a.car.auctionVolume - b.car.auctionVolume);
      default:
        if (a.change === null || b.change === null) return (a.change === null ? 1 : 0) - (b.change === null ? 1 : 0);
        return dir * (a.change - b.change);
    }
  });
};

export const sortPatch = (prefs: ScreenerPrefs, key: SortKey): Partial<ScreenerPrefs> =>
  prefs.sortKey === key
    ? { sortAsc: !prefs.sortAsc }
    : { sortKey: key, sortAsc: key === "name" };
