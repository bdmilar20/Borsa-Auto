import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  decodeOwned,
  encodeOwned,
  gainLoss,
  marketValueOf,
  monthKey,
  parseMoney,
  portfolioSeries,
  totals,
} from "@/lib/garageMath";
import type { GarageCar } from "@/lib/preferences";

const labels = (n: number, startYear = 2024) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(startYear, i, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
  );

const model = (history: number[], startYear = 2024) => ({
  priceHistory: history,
  monthLabels: labels(history.length, startYear),
});
const car = (over: Partial<GarageCar> = {}): GarageCar => ({
  id: "c",
  modelSlug: "x/y",
  year: 1990,
  purchasePrice: null,
  purchaseDate: null,
  notes: null,
  ...over,
});

describe("garageMath", () => {
  it("reads the latest median as market value", () => {
    expect(marketValueOf(model([10, 20, 30]))).toBe(30);
    expect(marketValueOf({ priceHistory: [] })).toBeNull();
  });

  it("computes gain and loss against cost", () => {
    expect(gainLoss(100_000, 125_000)).toEqual({ amount: 25_000, percent: 25 });
    expect(gainLoss(100_000, 90_000)?.percent).toBeCloseTo(-10);
    expect(gainLoss(null, 90_000)).toBeNull();
    expect(gainLoss(0, 90_000)).toBeNull();
  });

  it("totals only compare cars that have a purchase price", () => {
    const t = totals([
      { car: car({ purchasePrice: 100 }), model: model([100, 150]) },
      { car: car({ id: "d" }), model: model([200, 300]) },
    ]);
    expect(t.costBasis).toBe(100);
    expect(t.marketValue).toBe(450);
    expect(t.costedValue).toBe(150);
    expect(t.change?.percent).toBe(50);
    expect(totals([]).change).toBeNull();
  });

  it("builds the portfolio series from aligned months", () => {
    const series = portfolioSeries([
      { car: car(), model: model([10, 20, 30]) },
      { car: car({ id: "d" }), model: model([1, 2, 3]) },
    ]);
    expect(series.map((p) => p.v)).toEqual([11, 22, 33]);
    expect(series[0].t).toBe("2024-01-01");
  });

  it("starts a dated car at its purchase month and gives undated cars one shared start", () => {
    const series = portfolioSeries([
      { car: car({ purchaseDate: "2024-02-20" }), model: model([10, 20, 30]) },
      { car: car({ id: "d" }), model: model([100, 200, 300]) },
    ]);
    expect(series.map((p) => p.t)).toEqual(["2024-01-01", "2024-02-01", "2024-03-01"]);
    // Jan: only the undated car; Feb and Mar: both.
    expect(series.map((p) => p.v)).toEqual([100, 220, 330]);
  });

  it("clamps a purchase date before the model's data to its first month", () => {
    const series = portfolioSeries([{ car: car({ purchaseDate: "2001-01-01" }), model: model([5, 6]) }]);
    expect(series.map((p) => p.v)).toEqual([5, 6]);
    expect(portfolioSeries([])).toEqual([]);
  });

  it("round-trips owned car refs", () => {
    expect(decodeOwned(encodeOwned({ slug: "porsche/911", year: 1987 }))).toEqual({ slug: "porsche/911", year: 1987 });
    expect(decodeOwned("porsche/911")).toEqual({ slug: "porsche/911", year: null });
  });

  it("normalises months and money", () => {
    expect(monthKey("2022-03-15")).toBe("2022-03-01");
    expect(monthKey("")).toBeNull();
    expect(parseMoney("$110,000")).toBe(110_000);
    expect(parseMoney("85k")).toBe(85_000);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });
});
