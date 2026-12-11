import { quantile, type AuctionSale } from "@/lib/marketModel";

/** Sales this far back feed the value band; older prices describe a different market. */
export const BAND_DAYS = 730;
/** Below this many sales a percentile band is noise. */
export const MIN_BAND_SALES = 5;

export interface ValueBand {
  count: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
}

/**
 * The spread of real hammer prices over the last two years: the middle half
 * of sales is the typical range, the outer tenths are where a car is a deal
 * or a premium example. Null below `MIN_BAND_SALES` sold results.
 */
export function valueBand(
  sales: Pick<AuctionSale, "outcome" | "soldDate" | "soldPrice">[],
  now: number = Date.now(),
): ValueBand | null {
  const cutoff = new Date(now - BAND_DAYS * 86_400_000).toISOString().slice(0, 10);
  const prices = sales.filter((s) => s.outcome === "sold" && s.soldDate >= cutoff).map((s) => s.soldPrice);
  if (prices.length < MIN_BAND_SALES) return null;
  const [p10, p25, p75, p90] = [0.1, 0.25, 0.75, 0.9].map((q) => quantile(prices, q));
  if (p10 == null || p25 == null || p75 == null || p90 == null) return null;
  return { count: prices.length, p10, p25, p75, p90 };
}
