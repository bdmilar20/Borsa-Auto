import { describe, expect, it } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import { buildHeatCells, colourCap } from "@/lib/dashboardHeat";

const model = (make: string, name: string, volume: number, end: number): MarketModel => {
  const priceHistory = Array.from({ length: 24 }, (_, i) => 100 + (i * (end - 100)) / 23);
  return {
    id: `${make}/${name}`.toLowerCase(),
    make,
    model: name,
    yearStart: 1990,
    yearEnd: 1995,
    avgPrice: end,
    auctionVolume: volume,
    totalSales: volume * 4,
    lastSaleDate: "2026-12-01",
    priceHistory,
    monthLabels: priceHistory.map((_, i) => `M${i}`),
  };
};

describe("buildHeatCells", () => {
  const models = [model("Porsche", "911", 100, 150), model("Porsche", "944", 50, 90), model("BMW", "M3", 80, 110)];

  it("groups by make, sorted by volume, with a volume-weighted change", () => {
    const cells = buildHeatCells(models, 12, "make");
    expect(cells.map((c) => c.label)).toEqual(["Porsche", "BMW"]);
    expect(cells[0].volume).toBe(150);
    expect(cells[0].models).toBe(2);
    // The heavier model (up) outweighs the lighter one (down).
    expect(cells[0].change).toBeGreaterThan(0);
  });

  it("groups by era decade", () => {
    const cells = buildHeatCells(models, 12, "era");
    expect(cells).toHaveLength(1);
    expect(cells[0].label).toBe("1990s");
  });

  it("caps the number of cells", () => {
    expect(buildHeatCells(models, 12, "make", 1)).toHaveLength(1);
  });
});

describe("colourCap", () => {
  it("ignores a lone outlier and never drops below 1", () => {
    const cells = [1, 2, 3, 4, 5, 6, 7, 8, 9, 500].map((c, i) => ({
      id: String(i),
      label: String(i),
      volume: 1,
      change: c,
      models: 1,
    }));
    expect(colourCap(cells)).toBeLessThan(500);
    expect(colourCap([])).toBe(1);
  });
});
