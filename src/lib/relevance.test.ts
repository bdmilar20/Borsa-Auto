import { describe, expect, it } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import {
  filterToInterests,
  isMoverEligible,
  liquidityScore,
  rankByRelevance,
  sanityCapPercent,
} from "@/lib/relevance";

const NOW = new Date("2026-12-09").getTime();

const model = (overrides: Partial<MarketModel> = {}): MarketModel => {
  const priceHistory = overrides.priceHistory ?? Array.from({ length: 24 }, (_, i) => 100 + i);
  return {
    id: "porsche/911",
    make: "Porsche",
    model: "911",
    yearStart: 1965,
    yearEnd: 1989,
    avgPrice: priceHistory[priceHistory.length - 1],
    auctionVolume: 150,
    totalSales: 900,
    lastSaleDate: "2026-12-01",
    priceHistory,
    monthLabels: priceHistory.map((_, i) => `M${i}`),
    ...overrides,
  };
};

describe("liquidityScore", () => {
  it("rises with volume and falls with staleness", () => {
    const busy = liquidityScore(model({ auctionVolume: 100 }), undefined, NOW);
    const thin = liquidityScore(model({ auctionVolume: 10 }), undefined, NOW);
    const stale = liquidityScore(model({ auctionVolume: 100, lastSaleDate: "2025-12-01" }), undefined, NOW);
    expect(busy).toBeGreaterThan(thin);
    expect(busy).toBeGreaterThan(stale);
    expect(stale).toBeGreaterThan(0);
  });

  it("boosts followed makes and eras", () => {
    const base = liquidityScore(model(), undefined, NOW);
    expect(liquidityScore(model(), { makes: ["porsche"], eras: [] }, NOW)).toBeGreaterThan(base);
    expect(liquidityScore(model(), { makes: [], eras: ["1980s"] }, NOW)).toBeGreaterThan(base);
    expect(liquidityScore(model(), { makes: ["Ferrari"], eras: ["2010s"] }, NOW)).toBe(base);
  });
});

describe("rankByRelevance", () => {
  it("puts a busy mainstream model above an obscure make", () => {
    const obscure = model({ id: "international/scout", make: "International", model: "Scout", auctionVolume: 15 });
    const busy = model({ id: "porsche/911", auctionVolume: 150 });
    expect(rankByRelevance([obscure, busy], undefined, NOW)[0].id).toBe("porsche/911");
  });

  it("lets interests lift a smaller model past a bigger one", () => {
    const big = model({ id: "ford/mustang", make: "Ford", model: "Mustang", auctionVolume: 60, yearStart: 1965, yearEnd: 1973 });
    const small = model({ id: "lancia/delta", make: "Lancia", model: "Delta", auctionVolume: 30, yearStart: 1986, yearEnd: 1993 });
    const interests = { makes: ["Lancia"], eras: ["1980s"] };
    expect(rankByRelevance([big, small], undefined, NOW)[0].id).toBe("ford/mustang");
    expect(rankByRelevance([big, small], interests, NOW)[0].id).toBe("lancia/delta");
  });
});

describe("filterToInterests", () => {
  const a = model({ id: "a", make: "Porsche", yearStart: 1965, yearEnd: 1969 });
  const b = model({ id: "b", make: "Ferrari", yearStart: 1985, yearEnd: 1989 });
  it("keeps matches by make or era, and everything when empty", () => {
    expect(filterToInterests([a, b], { makes: ["Ferrari"], eras: [] }).map((m) => m.id)).toEqual(["b"]);
    expect(filterToInterests([a, b], { makes: [], eras: ["1960s"] }).map((m) => m.id)).toEqual(["a"]);
    expect(filterToInterests([a, b], { makes: [], eras: [] })).toHaveLength(2);
    expect(filterToInterests([a, b])).toHaveLength(2);
  });
});

describe("isMoverEligible", () => {
  it("accepts a liquid model with a real baseline and a plausible move", () => {
    expect(isMoverEligible(model(), 12)).toBe(true);
  });

  it("rejects the Yugo GV case: two sales, +3746%", () => {
    const yugo = model({
      id: "yugo/gv",
      make: "Yugo",
      model: "GV",
      auctionVolume: 2,
      priceHistory: [1000, ...Array(10).fill(1000), 38_460, 38_460],
    });
    expect(isMoverEligible(yugo, 12)).toBe(false);
  });

  it("rejects the Ford GT case: thin-ish volume, +2898% over a year", () => {
    const history = Array.from({ length: 13 }, (_, i) => (i < 12 ? 50_000 : 1_499_000));
    const gt = model({ id: "ford/gt", make: "Ford", model: "GT", auctionVolume: 30, priceHistory: history });
    expect(isMoverEligible(gt, 12)).toBe(false);
    // The same move on a deep market is believable.
    expect(isMoverEligible({ ...gt, auctionVolume: 150 }, 12)).toBe(true);
  });

  it("rejects a window that starts on a carried-forward price", () => {
    const history = Array.from({ length: 24 }, (_, i) => 100 + i);
    const observed = history.map((_, i) => i !== history.length - 1 - 12);
    expect(isMoverEligible(model({ priceHistory: history, observed }), 12)).toBe(false);
    expect(isMoverEligible(model({ priceHistory: history, observed: history.map(() => true) }), 12)).toBe(true);
  });

  it("requires at least 24 sales in the last year", () => {
    expect(isMoverEligible(model({ auctionVolume: 23 }), 12)).toBe(false);
    expect(isMoverEligible(model({ auctionVolume: 24 }), 12)).toBe(true);
  });

  it("scales the cap with the window", () => {
    expect(sanityCapPercent(3)).toBe(300);
    expect(sanityCapPercent(60)).toBeGreaterThan(sanityCapPercent(12));
  });
});
