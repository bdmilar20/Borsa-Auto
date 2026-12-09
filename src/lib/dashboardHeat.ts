import type { MarketModel } from "@/lib/marketModel";
import { changeOver } from "@/lib/marketMetrics";
import { eraOf, segmentOf } from "@/lib/carContext";

/**
 * Heat map cells: models grouped by make, segment or era, each cell sized by
 * trailing-12-month sales and coloured by volume-weighted price change.
 */

export type HeatGroup = "make" | "segment" | "era";

export interface HeatCell {
  id: string;
  label: string;
  /** Sold auctions in the last 12 months across the group's models. */
  volume: number;
  /** Volume-weighted percent change over the window. */
  change: number;
  models: number;
}

const keyOf = (model: MarketModel, group: HeatGroup): string => {
  if (group === "make") return model.make;
  if (group === "segment") return segmentOf(model);
  return eraOf(model).decade;
};

export function buildHeatCells(models: readonly MarketModel[], months: number, group: HeatGroup, max = 28): HeatCell[] {
  const byKey = new Map<string, { volume: number; weighted: number; models: number }>();
  for (const car of models) {
    if (car.auctionVolume <= 0) continue;
    const key = keyOf(car, group);
    if (group === "era" && key === "Unknown") continue;
    const entry = byKey.get(key) ?? { volume: 0, weighted: 0, models: 0 };
    // Weighted by volume: a group's number follows the models that actually trade.
    entry.weighted += changeOver(car.priceHistory, months) * car.auctionVolume;
    entry.volume += car.auctionVolume;
    entry.models += 1;
    byKey.set(key, entry);
  }
  return [...byKey.entries()]
    .map(([label, e]) => ({ id: label, label, volume: e.volume, change: e.weighted / e.volume, models: e.models }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, max);
}

/**
 * Magnitude that maps to full colour: the 90th percentile of |change|, so one
 * runaway cell does not wash every other tile out to near-black.
 */
export function colourCap(cells: readonly HeatCell[]): number {
  const abs = cells.map((c) => Math.abs(c.change)).sort((a, b) => a - b);
  if (abs.length === 0) return 1;
  const p90 = abs[Math.max(0, Math.ceil(abs.length * 0.9) - 1)];
  return Math.max(p90, 1);
}
