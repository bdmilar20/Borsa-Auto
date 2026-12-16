import { changeOver } from "@/lib/marketMetrics";


export interface MarketModel {
  id: string;
  parentId?: string;
  make: string;
  model: string;
  yearStart: number;
  yearEnd: number;
  avgPrice: number;
  auctionVolume: number;
  totalSales: number;
  lastSaleDate: string | null;
  priceHistory: number[];
  monthLabels: string[];
  observed?: boolean[];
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
  monthly_median: (number | null)[] | null;
  monthly_count?: number[] | null;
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

export const MIN_SALES_FOR_RANKING = 12;

export const MIN_ENDPOINT_SALES = 5;

export const quotedChange = (m: Pick<MarketModel, "priceHistory" | "observed" | "sampleSizes">, months: number): number | null =>
  isChangeMeasurable(m, months) ? changeOver(m.priceHistory, months) : null;

export const isChangeMeasurable = (m: Pick<MarketModel, "priceHistory" | "observed" | "sampleSizes">, months: number): boolean => {
  const last = m.priceHistory.length - 1;
  const start = Math.max(0, last - months);
  if (last < 1) return false;
  if (m.observed && (!m.observed[start] || !m.observed[last])) return false;
  const sizes = m.sampleSizes;
  return !sizes || ((sizes[start] ?? 0) >= MIN_ENDPOINT_SALES && (sizes[last] ?? 0) >= MIN_ENDPOINT_SALES);
};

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

export function fillHistory(
  medians: (number | null)[],
  firstMonth: string,
  counts?: (number | string)[] | null,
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

export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface ModelFamily {
  id: string;
  name: string;
  root: MarketModel | null;
  variants: MarketModel[];
}

export function familyOf(id: string, models: MarketModel[]): ModelFamily | null {
  const self = models.find((m) => m.id === id);
  const familyId = self?.parentId ?? id;
  const root = models.find((m) => m.id === familyId) ?? null;
  const variants = models.filter((m) => m.parentId === familyId).sort((a, b) => a.avgPrice - b.avgPrice);
  if (!root && variants.length === 0) return null;
  return { id: familyId, name: root?.model ?? familyName(familyId, variants), root, variants };
}

export function familyName(slug: string, variants: Pick<MarketModel, "model">[]): string {
  const names = variants.map((v) => v.model.split(/\s+/));
  const shared: string[] = [];
  for (let i = 0; names.length > 1 && names.every((n) => n.length > i + 1 && n[i] === names[0][i]); i++) {
    shared.push(names[0][i]);
  }
  if (shared.length > 0) return shared.join(" ");
  const tail = slug.slice(slug.indexOf("/") + 1);
  return tail
    .split("-")
    .filter(Boolean)
    .map((w) => (/\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

export interface DormantModel {
  id: string;
  parentId?: string;
  make: string;
  model: string;
  yearStart: number;
  yearEnd: number;
  totalSales: number;
  lastSaleDate: string | null;
}

export type DormantModelRow = Pick<
  ModelStatsRow,
  "slug" | "make" | "model" | "year_min" | "year_max" | "sales_total" | "last_sale_date" | "parent_slug"
>;

export const toDormantModel = (row: DormantModelRow | null): DormantModel | null =>
  row && row.make && row.model
    ? {
        id: row.slug,
        parentId: row.parent_slug ?? undefined,
        make: row.make,
        model: row.model,
        yearStart: row.year_min ?? 0,
        yearEnd: row.year_max ?? 0,
        totalSales: row.sales_total,
        lastSaleDate: row.last_sale_date,
      }
    : null;
