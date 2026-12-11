
/**
 * The live market model: one BaT model with its monthly price history, as every
 * dashboard panel consumes it. Pure types and mapping only; the Supabase reads
 * live in `auctionsQueries.ts`.
 */

/** One model as every dashboard panel sees it. */
export interface MarketModel {
  /**
   * Model slug, e.g. `porsche/993`. Also the `/car/:make/:model` route. Usually
   * BaT's own model page; a variant split from one (`lamborghini/aventador-svj`)
   * has its own slug and names its page in `parentId`.
   */
  id: string;
  /** The model this one is a variant of: make → model → variant. Absent for a model itself. */
  parentId?: string;
  make: string;
  model: string;
  yearStart: number;
  yearEnd: number;
  /** Latest point of `priceHistory`: the current rolling median sale price. */
  avgPrice: number;
  /** Sold auctions in the last 12 months. */
  auctionVolume: number;
  totalSales: number;
  lastSaleDate: string | null;
  /** Monthly prices, oldest first, ending with the current month. */
  priceHistory: number[];
  /** `Mon YYYY` label for each point of `priceHistory`. */
  monthLabels: string[];
  /**
   * Aligned with `priceHistory`: true where that month's rolling median came from
   * real sales, false where the price was carried forward over a gap. Optional so
   * hand-built models (tests, mocks) need not supply it; absent means "assume real".
   */
  observed?: boolean[];
  /**
   * Aligned with `priceHistory`: how many sales each month's rolling median rests
   * on (0 where the price was carried forward). Optional like `observed`.
   */
  sampleSizes?: number[];
}

export interface ModelStatsRow {
  slug: string;
  make: string | null;
  model: string | null;
  year_min: number | null;
  year_max: number | null;
  sales_total: number;
  sales_12m: number;
  last_sale_date: string | null;
  first_month: string;
  monthly_median: (number | null)[];
  /** Sales behind each rolling median; absent on rows from before the column existed. */
  monthly_count?: number[] | null;
  /** The BaT page a variant was split from (`lamborghini/aventador` for the SVJ); null for a page itself. */
  parent_slug?: string | null;
}

export interface AuctionSale {
  id: number;
  title: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  soldPrice: number;
  soldDate: string;
  outcome: "sold" | "bid_to";
  mileage: number | null;
  url: string | null;
}

export interface MarketSnapshot {
  sales12m: number | null;
  bidTo12m: number | null;
  topSale: AuctionSale | null;
}

/**
 * Models with fewer sales in the last 12 months than this are too thin to rank as
 * movers: one a month. The finer guard is `MIN_ENDPOINT_SALES`; this floor only
 * keeps models that sell a few times a year out of a list about market moves.
 * It was 24, which also hid the blue chips that trade rarely by nature (Ford GT
 * 2nd generation, 300SL); see `isMoverEligible`.
 */
export const MIN_SALES_FOR_RANKING = 12;

/**
 * A change is quoted only when the rolling medians at both ends of the window
 * each rest on at least this many sales. Below it one lot is the price: a $43k
 * trailer filed under the Ford GT made a month read $43k ("Ford GT +2686%"), and
 * two Yugo sales made "+3746%". Three was tried and is too few: three sales can
 * be all GT3 RS one quarter and all base GT3 the next ("997 GT3 +145%").
 */
export const MIN_ENDPOINT_SALES = 5;

// One formatter and a label per calendar month. `toLocaleDateString` with
// options builds a new Intl.DateTimeFormat on every call; over every model's
// monthly series that was ~20 s of main-thread work on a throttled phone
// (Lighthouse, 2026-12-10). There are only ~80 distinct months.
const MONTH_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const labelCache = new Map<number, string>();
const monthLabel = (year: number, monthIndex: number): string => {
  const key = year * 12 + monthIndex;
  let label = labelCache.get(key);
  if (label === undefined) {
    label = MONTH_FORMAT.format(new Date(Date.UTC(year, monthIndex, 1)));
    labelCache.set(key, label);
  }
  return label;
};

/**
 * Turn the view's nullable monthly medians into a chartable series.
 *
 * Months before the model's first sale are dropped rather than drawn as zero.
 * A gap after that — no sales in a three-month window — carries the previous
 * price forward: the market had no new information, so the last price stands.
 * No value is ever interpolated or invented.
 */
export function fillHistory(
  medians: (number | null)[],
  firstMonth: string,
  counts?: number[] | null,
): { priceHistory: number[]; monthLabels: string[]; observed: boolean[]; sampleSizes?: number[] } {
  const start = medians.findIndex((v) => v != null && v > 0);
  if (start === -1) return { priceHistory: [], monthLabels: [], observed: [] };

  const [y, m] = firstMonth.split("-").map(Number);
  const priceHistory: number[] = [];
  const monthLabels: string[] = [];
  const observed: boolean[] = [];
  let last = 0;
  for (let i = start; i < medians.length; i++) {
    const v = medians[i];
    const real = v != null && v > 0;
    if (real) last = v;
    observed.push(real);
    priceHistory.push(last);
    monthLabels.push(monthLabel(y, m - 1 + i));
  }
  const sampleSizes = Array.isArray(counts) && counts.length === medians.length
    ? counts.slice(start).map((n, i) => (observed[i] ? Number(n) || 0 : 0))
    : undefined;
  return { priceHistory, monthLabels, observed, ...(sampleSizes ? { sampleSizes } : {}) };
}

/** Null when the model has no priced month in the last five years. */
export function toMarketModel(row: ModelStatsRow): MarketModel | null {
  const { priceHistory, monthLabels, observed, sampleSizes } = fillHistory(
    row.monthly_median ?? [],
    row.first_month,
    row.monthly_count,
  );
  if (priceHistory.length === 0 || !row.make || !row.model) return null;
  return {
    id: row.slug,
    parentId: row.parent_slug ?? undefined,
    make: row.make,
    model: row.model,
    yearStart: row.year_min ?? 0,
    yearEnd: row.year_max ?? 0,
    avgPrice: priceHistory[priceHistory.length - 1],
    auctionVolume: row.sales_12m,
    totalSales: row.sales_total,
    lastSaleDate: row.last_sale_date,
    priceHistory,
    monthLabels,
    observed,
    ...(sampleSizes ? { sampleSizes } : {}),
  };
}

/** Linear-interpolated quantile of an unsorted list; null when empty. */
export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** The model a page belongs under: itself, or the model it is a variant of. */
export const familyRoot = (car: MarketModel, models: MarketModel[]): MarketModel =>
  (car.parentId && models.find((m) => m.id === car.parentId)) || car;
