import type { AuctionSale } from "@/lib/marketModel";
import type { ChartMarker, VolumePoint } from "@/components/charts/types";

/**
 * Figures derived from a model's individual sales: the stat strip's tiles, the
 * monthly sales count behind the volume bars and the dots on the price chart.
 * Pure functions over rows already fetched, so the page can show them without a
 * second source of truth for what "a sale" is.
 */

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 365;

export interface SaleStats {
  /** Sold results in the last 12 months. */
  count: number;
  /** Sum of those hammer prices, USD. */
  dollarVolume: number;
  lowest: AuctionSale | null;
  top: AuctionSale | null;
  /** Newest sold result of all time, within the rows given. */
  mostRecent: AuctionSale | null;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Reserve-not-met results are bids, not sales: they never enter the strip or the volume. */
export const soldOnly = (sales: AuctionSale[]): AuctionSale[] =>
  sales.filter((s) => s.outcome === "sold");

export function summarizeSales(sales: AuctionSale[], now: number = Date.now()): SaleStats {
  const sold = soldOnly(sales);
  const cutoff = isoDay(now - WINDOW_DAYS * DAY_MS);
  const recent = sold.filter((s) => s.soldDate >= cutoff);

  let lowest: AuctionSale | null = null;
  let top: AuctionSale | null = null;
  let dollarVolume = 0;
  for (const s of recent) {
    dollarVolume += s.soldPrice;
    if (!lowest || s.soldPrice < lowest.soldPrice) lowest = s;
    if (!top || s.soldPrice > top.soldPrice) top = s;
  }
  const mostRecent = sold.reduce<AuctionSale | null>(
    (best, s) => (!best || s.soldDate > best.soldDate ? s : best),
    null,
  );
  return { count: recent.length, dollarVolume, lowest, top, mostRecent };
}

/** Sold results per calendar month, for the chart's volume bars. Oldest first. */
export function monthlySalesCounts(sales: AuctionSale[]): VolumePoint[] {
  const counts = new Map<string, number>();
  for (const s of soldOnly(sales)) {
    const month = `${s.soldDate.slice(0, 7)}-01`;
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => ({ t, v }));
}

const LABEL_MAX = 56;

/** Individual results as chart markers: sold as circles, reserve-not-met as diamonds. */
export function salesToMarkers(sales: AuctionSale[]): ChartMarker[] {
  return sales.map((s) => {
    const raw = (s.title ?? [s.year, s.make, s.model].filter(Boolean).join(" ")).trim();
    return {
      t: s.soldDate,
      v: s.soldPrice,
      label: raw.length > LABEL_MAX ? `${raw.slice(0, LABEL_MAX - 1)}…` : raw || undefined,
      href: s.url ?? undefined,
      variant: s.outcome === "sold" ? "sold" : "bid",
    };
  });
}
