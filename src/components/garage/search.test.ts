import { describe, expect, it } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import { searchModels } from "./search";

const m = (id: string, make: string, model: string, years: [number, number], volume = 10): MarketModel => ({
  id,
  make,
  model,
  yearStart: years[0],
  yearEnd: years[1],
  avgPrice: 50_000,
  auctionVolume: volume,
  totalSales: volume,
  lastSaleDate: null,
  priceHistory: [50_000],
  monthLabels: ["Nov 2026"],
});

const models = [
  m("porsche/964", "Porsche", "964 911 Carrera 2", [1990, 1994]),
  m("porsche/356b", "Porsche", "356B", [1960, 1964]),
  m("honda/s2000", "Honda", "S2000", [1999, 2009]),
];

describe("searchModels", () => {
  it("matches every token against make and model", () => {
    expect(searchModels(models, "porsche 964").map((x) => x.id)).toEqual(["porsche/964"]);
  });

  it("does not match a number as a substring of a year range", () => {
    expect(searchModels(models, "964").map((x) => x.id)).toEqual(["porsche/964"]);
  });

  it("matches a four-digit token inside the production years", () => {
    expect(searchModels(models, "porsche 1962").map((x) => x.id)).toEqual(["porsche/356b"]);
  });

  it("honours exclusions and empty queries", () => {
    expect(searchModels(models, "honda", ["honda/s2000"])).toEqual([]);
    expect(searchModels(models, "  ")).toEqual([]);
  });
});
