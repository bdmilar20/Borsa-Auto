import { describe, expect, it } from "vitest";
import type { AuctionSale } from "@/lib/marketModel";
import {
  hasPlausibleMileage,
  mileageBands,
  recentSales,
  sortSales,
  yearBreakdown,
  yearBreakdownSupported,
} from "./comparables";

const NOW = Date.UTC(2026, 11, 9);

let id = 0;
const sale = (over: Partial<AuctionSale> = {}): AuctionSale => ({
  id: ++id,
  title: `car ${id}`,
  year: 1996,
  make: "Porsche",
  model: "993",
  soldPrice: 100_000,
  soldDate: "2026-06-01",
  outcome: "sold",
  mileage: 50_000,
  url: `https://example.test/${id}`,
  ...over,
});

describe("sortSales", () => {
  const a = sale({ soldDate: "2026-01-01", soldPrice: 90_000, mileage: 20_000, year: 1995 });
  const b = sale({ soldDate: "2026-03-01", soldPrice: 120_000, mileage: null, year: 1997 });
  const c = sale({ soldDate: "2026-02-01", soldPrice: 100_000, mileage: 80_000, year: null });

  it("sorts by price both ways", () => {
    expect(sortSales([a, b, c], "price", "asc").map((s) => s.id)).toEqual([a.id, c.id, b.id]);
    expect(sortSales([a, b, c], "price", "desc").map((s) => s.id)).toEqual([b.id, c.id, a.id]);
  });

  it("puts missing values last in either direction", () => {
    expect(sortSales([a, b, c], "mileage", "asc").map((s) => s.id)).toEqual([a.id, c.id, b.id]);
    expect(sortSales([a, b, c], "mileage", "desc").map((s) => s.id)).toEqual([c.id, a.id, b.id]);
    expect(sortSales([a, b, c], "year", "desc").slice(-1)[0]?.id).toBe(c.id);
  });

  it("sorts by date and does not mutate its input", () => {
    const input = [a, b, c];
    expect(sortSales(input, "date", "desc").map((s) => s.id)).toEqual([b.id, c.id, a.id]);
    expect(input.map((s) => s.id)).toEqual([a.id, b.id, c.id]);
  });
});

describe("recentSales", () => {
  it("keeps the last two years only", () => {
    const old = sale({ soldDate: "2024-12-01" });
    const fresh = sale({ soldDate: "2025-01-01" });
    expect(recentSales([old, fresh], NOW)).toEqual([fresh]);
  });
});

describe("mileage", () => {
  it("rejects missing, zero and implausible readings", () => {
    expect(hasPlausibleMileage(sale({ mileage: null }))).toBe(false);
    expect(hasPlausibleMileage(sale({ mileage: 0 }))).toBe(false);
    expect(hasPlausibleMileage(sale({ mileage: 900_000 }))).toBe(false);
    expect(hasPlausibleMileage(sale({ mileage: 12 }))).toBe(true);
  });

  it("splits sold sales into equal-count bands with a median each", () => {
    const sales = Array.from({ length: 15 }, (_, i) =>
      sale({ mileage: (i + 1) * 10_000, soldPrice: 200_000 - i * 10_000 }),
    );
    sales.push(sale({ mileage: 5_000, soldPrice: 1, outcome: "bid_to" }));
    const bands = mileageBands(sales, 5);
    expect(bands).toHaveLength(5);
    expect(bands.map((b) => b.count)).toEqual([3, 3, 3, 3, 3]);
    expect(bands[0]).toMatchObject({ from: 10_000, to: 30_000, mid: 20_000, median: 190_000 });
    expect(bands[4]).toMatchObject({ from: 130_000, to: 150_000, median: 70_000 });
  });

  it("returns no bands when too few sales have mileage", () => {
    expect(mileageBands([sale(), sale(), sale()], 5)).toEqual([]);
  });
});

describe("yearBreakdown", () => {
  it("groups sold sales by year with median and quartiles", () => {
    const rows = yearBreakdown([
      sale({ year: 1995, soldPrice: 100 }),
      sale({ year: 1995, soldPrice: 200 }),
      sale({ year: 1995, soldPrice: 300 }),
      sale({ year: 1994, soldPrice: 50 }),
      sale({ year: 1994, soldPrice: 999, outcome: "bid_to" }),
      sale({ year: null, soldPrice: 10 }),
    ]);
    expect(rows).toEqual([
      { year: 1994, count: 1, median: 50, p25: 50, p75: 50 },
      { year: 1995, count: 3, median: 200, p25: 150, p75: 250 },
    ]);
  });

  it("is supported only when two years have enough sales", () => {
    const row = (year: number, count: number) => ({ year, count, median: 1, p25: 1, p75: 1 });
    expect(yearBreakdownSupported([row(1995, 3), row(1996, 1)])).toBe(false);
    expect(yearBreakdownSupported([row(1995, 3), row(1996, 4)])).toBe(true);
  });
});
