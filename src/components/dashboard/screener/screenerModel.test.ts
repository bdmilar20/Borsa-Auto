import { describe, expect, it } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import { DEFAULT_PREFS, filterRows, sortPatch, sortRows, type ScreenerRow } from "./screenerModel";

const car = (id: string, make: string, model: string, avgPrice: number, auctionVolume = 10): MarketModel => ({
  id,
  make,
  model,
  yearStart: 1970,
  yearEnd: 1980,
  avgPrice,
  auctionVolume,
  totalSales: auctionVolume * 5,
  lastSaleDate: "2026-12-01",
  priceHistory: [avgPrice, avgPrice],
  monthLabels: ["M0", "M1"],
});

const rows: ScreenerRow[] = [
  { car: car("porsche/911", "Porsche", "911", 120_000, 50), change: 8 },
  { car: car("bmw/m3", "BMW", "M3", 60_000, 30), change: -4 },
  { car: car("mazda/mx5", "Mazda", "MX-5", 12_000, 80), change: 0 },
];
const ids = (list: ScreenerRow[]) => list.map((r) => r.car.id);

describe("filterRows", () => {
  it("matches the query against make and model, case-insensitively", () => {
    expect(ids(filterRows(rows, "  bmw m3 ", DEFAULT_PREFS))).toEqual(["bmw/m3"]);
  });

  it("applies make, price band and direction together", () => {
    expect(ids(filterRows(rows, "", { ...DEFAULT_PREFS, makes: ["Porsche", "BMW"] }))).toEqual(["porsche/911", "bmw/m3"]);
    expect(ids(filterRows(rows, "", { ...DEFAULT_PREFS, price: "50to100" }))).toEqual(["bmw/m3"]);
    // Flat counts as a gainer, not a decliner.
    expect(ids(filterRows(rows, "", { ...DEFAULT_PREFS, direction: "up" }))).toEqual(["porsche/911", "mazda/mx5"]);
    expect(ids(filterRows(rows, "", { ...DEFAULT_PREFS, direction: "down" }))).toEqual(["bmw/m3"]);
  });
});

describe("sortRows", () => {
  const rank = new Map([
    ["mazda/mx5", 0],
    ["porsche/911", 1],
    ["bmw/m3", 2],
  ]);

  it("puts the best relevance rank first by default", () => {
    expect(ids(sortRows(rows, "relevance", false, rank))).toEqual(["mazda/mx5", "porsche/911", "bmw/m3"]);
  });

  it("sorts each column in the requested direction without mutating its input", () => {
    expect(ids(sortRows(rows, "avgPrice", false, rank))).toEqual(["porsche/911", "bmw/m3", "mazda/mx5"]);
    expect(ids(sortRows(rows, "change", true, rank))).toEqual(["bmw/m3", "mazda/mx5", "porsche/911"]);
    expect(ids(sortRows(rows, "volume", false, rank))).toEqual(["mazda/mx5", "porsche/911", "bmw/m3"]);
    expect(ids(sortRows(rows, "name", true, rank))).toEqual(["bmw/m3", "mazda/mx5", "porsche/911"]);
    expect(ids(rows)).toEqual(["porsche/911", "bmw/m3", "mazda/mx5"]);
  });
});

describe("sortPatch", () => {
  it("flips the active column and starts a new one descending, names ascending", () => {
    expect(sortPatch({ ...DEFAULT_PREFS, sortKey: "change", sortAsc: false }, "change")).toEqual({ sortAsc: true });
    expect(sortPatch(DEFAULT_PREFS, "avgPrice")).toEqual({ sortKey: "avgPrice", sortAsc: false });
    expect(sortPatch(DEFAULT_PREFS, "name")).toEqual({ sortKey: "name", sortAsc: true });
  });
});

describe("unquoted changes", () => {
  const thin: ScreenerRow = { car: car("aprilia/rs", "Aprilia", "RS", 18_000, 11), change: null };
  const withThin = [...rows, thin];

  it("are neither gainers nor decliners", () => {
    expect(ids(filterRows(withThin, "", { ...DEFAULT_PREFS, direction: "up" }))).not.toContain("aprilia/rs");
    expect(ids(filterRows(withThin, "", { ...DEFAULT_PREFS, direction: "down" }))).not.toContain("aprilia/rs");
    expect(ids(filterRows(withThin, "", DEFAULT_PREFS))).toContain("aprilia/rs");
  });

  it("sort last whichever way the change column is sorted", () => {
    const rank = new Map<string, number>();
    expect(ids(sortRows(withThin, "change", false, rank)).slice(-1)[0]).toBe("aprilia/rs");
    expect(ids(sortRows(withThin, "change", true, rank)).slice(-1)[0]).toBe("aprilia/rs");
    expect(ids(sortRows(withThin, "change", false, rank)).slice(0, 3)).toEqual(["porsche/911", "mazda/mx5", "bmw/m3"]);
  });
});

describe("relevance order", () => {
  it("puts models the ranking leaves out after every ranked model", () => {
    const moto: ScreenerRow = { car: car("aprilia/rs", "Aprilia", "RS", 18_000, 11), change: null };
    const rank = new Map([
      ["porsche/911", 0],
      ["bmw/m3", 1],
      ["mazda/mx5", 2],
    ]);
    expect(ids(sortRows([moto, ...rows], "relevance", false, rank))).toEqual(["porsche/911", "bmw/m3", "mazda/mx5", "aprilia/rs"]);
  });
});
