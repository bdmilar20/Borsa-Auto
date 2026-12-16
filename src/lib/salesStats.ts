import type { AuctionSale } from "@/lib/marketModel";
import type { ChartMarker, VolumePoint } from "@/components/charts/types";


const DAY_MS = 86_400_000;
const WINDOW_DAYS = 365;

export interface SaleStats {
  count: number;
  dollarVolume: number;
  lowest: AuctionSale | null;
  top: AuctionSale | null;
  mostRecent: AuctionSale | null;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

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

export function monthlySalesCounts(sales: AuctionSale[]): VolumePoint[] {
  const counts = new Map<string, number>();
  for (const s of soldOnly(sales)) {
    const month = `${s.soldDate.slice(0, 7)}-01`;
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => ({ t, v }));
}

const LABEL_MAX = 56;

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
