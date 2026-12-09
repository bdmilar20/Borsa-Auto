import { describe, expect, it } from "vitest";
import type { AuctionSale } from "@/lib/marketModel";
import { monthlySalesCounts, salesToMarkers, soldOnly, summarizeSales } from "./salesStats";

const NOW = Date.UTC(2026, 11, 9);

let id = 0;
const sale = (soldDate: string, soldPrice: number, outcome: "sold" | "bid_to" = "sold"): AuctionSale => ({
  id: ++id,
  title: `${soldDate} car`,
  year: 1996,
  make: "Porsche",
  model: "993",
  soldPrice,
  soldDate,
  outcome,
  mileage: null,
  url: `https://example.test/${id}`,
});

const rows = [
  sale("2026-12-01", 90_000),
  sale("2026-11-20", 70_000),
  sale("2026-11-02", 120_000, "bid_to"),
  sale("2026-03-10", 100_000),
  sale("2025-11-01", 50_000), // outside the 12-month window
];

describe("summarizeSales", () => {
  it("counts only sold results inside twelve months", () => {
    const s = summarizeSales(rows, NOW);
    expect(s.count).toBe(3);
    expect(s.dollarVolume).toBe(260_000);
    expect(s.lowest?.soldPrice).toBe(70_000);
    expect(s.top?.soldPrice).toBe(100_000);
    expect(s.mostRecent?.soldDate).toBe("2026-12-01");
  });

  it("returns empty figures for no sales", () => {
    const s = summarizeSales([], NOW);
    expect(s).toEqual({ count: 0, dollarVolume: 0, lowest: null, top: null, mostRecent: null });
  });
});

describe("monthlySalesCounts", () => {
  it("buckets sold results by month, oldest first, ignoring bids", () => {
    expect(monthlySalesCounts(rows)).toEqual([
      { t: "2025-11-01", v: 1 },
      { t: "2026-03-01", v: 1 },
      { t: "2026-11-01", v: 1 },
      { t: "2026-12-01", v: 1 },
    ]);
  });
});

describe("salesToMarkers", () => {
  it("marks bid-to results with the bid variant and keeps the link", () => {
    const m = salesToMarkers(rows);
    expect(m).toHaveLength(rows.length);
    expect(m[2].variant).toBe("bid");
    expect(m[0].variant).toBe("sold");
    expect(m[0].href).toMatch(/^https:/);
  });

  it("filters to sold with soldOnly", () => {
    expect(soldOnly(rows)).toHaveLength(4);
  });
});
