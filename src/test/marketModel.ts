import type { MarketModel } from "@/lib/marketModel";

export const model = (id: string, make: string, price: number, volume: number, years: [number, number] = [1990, 1995]): MarketModel => ({
  id,
  make,
  model: id.split("/")[1],
  yearStart: years[0],
  yearEnd: years[1],
  avgPrice: price,
  auctionVolume: volume,
  totalSales: volume * 3,
  lastSaleDate: "2026-11-20",
  priceHistory: [price, price],
  monthLabels: ["Oct 2026", "Nov 2026"],
});
