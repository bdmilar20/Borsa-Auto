import { describe, expect, it } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import { changeOver } from "@/lib/marketMetrics";
import {
  filterToInterests,
  isMoverEligible,
  liquidityScore,
  rankByRelevance,
  sanityCapPercent,
  sanityFloorPercent,
} from "@/lib/relevance";

const NOW = new Date("2026-12-09").getTime();

const model = (overrides: Partial<MarketModel> = {}): MarketModel => {
  const priceHistory =
    overrides.priceHistory ?? Array.from({ length: 24 }, (_, i) => 100 + i);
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
    const stale = liquidityScore(
      model({ auctionVolume: 100, lastSaleDate: "2025-12-01" }),
      undefined,
      NOW,
    );
    expect(busy).toBeGreaterThan(thin);
    expect(busy).toBeGreaterThan(stale);
    expect(stale).toBeGreaterThan(0);
  });

  it("boosts followed makes and eras", () => {
    const base = liquidityScore(model(), undefined, NOW);
    expect(
      liquidityScore(model(), { makes: ["porsche"], eras: [] }, NOW),
    ).toBeGreaterThan(base);
    expect(
      liquidityScore(model(), { makes: [], eras: ["1980s"] }, NOW),
    ).toBeGreaterThan(base);
    expect(
      liquidityScore(model(), { makes: ["Ferrari"], eras: ["2010s"] }, NOW),
    ).toBe(base);
  });
});

describe("rankByRelevance", () => {
  it("puts a busy mainstream model above an obscure make", () => {
    const obscure = model({
      id: "international/scout",
      make: "International",
      model: "Scout",
      auctionVolume: 15,
    });
    const busy = model({ id: "porsche/911", auctionVolume: 150 });
    expect(rankByRelevance([obscure, busy], undefined, NOW)[0].id).toBe(
      "porsche/911",
    );
  });

  it("lets interests lift a smaller model past a bigger one", () => {
    const big = model({
      id: "ford/mustang",
      make: "Ford",
      model: "Mustang",
      auctionVolume: 60,
      avgPrice: 50_000,
      yearStart: 1965,
      yearEnd: 1973,
    });
    const small = model({
      id: "lancia/delta",
      make: "Lancia",
      model: "Delta",
      auctionVolume: 30,
      avgPrice: 50_000,
      yearStart: 1986,
      yearEnd: 1993,
    });
    const interests = { makes: ["Lancia"], eras: ["1980s"] };
    expect(rankByRelevance([big, small], undefined, NOW)[0].id).toBe(
      "ford/mustang",
    );
    expect(rankByRelevance([big, small], interests, NOW)[0].id).toBe(
      "lancia/delta",
    );
  });
});

describe("filterToInterests", () => {
  const a = model({ id: "a", make: "Porsche", yearStart: 1965, yearEnd: 1969 });
  const b = model({ id: "b", make: "Ferrari", yearStart: 1985, yearEnd: 1989 });
  it("keeps matches by make or era, and everything when empty", () => {
    expect(
      filterToInterests([a, b], { makes: ["Ferrari"], eras: [] }).map(
        (m) => m.id,
      ),
    ).toEqual(["b"]);
    expect(
      filterToInterests([a, b], { makes: [], eras: ["1960s"] }).map(
        (m) => m.id,
      ),
    ).toEqual(["a"]);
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
    const history = Array.from({ length: 13 }, (_, i) =>
      i < 12 ? 50_000 : 1_499_000,
    );
    const gt = model({
      id: "ford/gt",
      make: "Ford",
      model: "GT",
      auctionVolume: 30,
      priceHistory: history,
    });
    expect(isMoverEligible(gt, 12)).toBe(false);
    // The same move on a deep market is believable.
    expect(isMoverEligible({ ...gt, auctionVolume: 150 }, 12)).toBe(true);
  });

  it("rejects a window that starts on a carried-forward price", () => {
    const history = Array.from({ length: 24 }, (_, i) => 100 + i);
    const observed = history.map((_, i) => i !== history.length - 1 - 12);
    expect(
      isMoverEligible(model({ priceHistory: history, observed }), 12),
    ).toBe(false);
    expect(
      isMoverEligible(
        model({ priceHistory: history, observed: history.map(() => true) }),
        12,
      ),
    ).toBe(true);
  });

  it("rejects implausible falls too: BMW 2002tii -67%, Buick Roadmaster -63%", () => {
    const fall = (drop: number) =>
      Array.from({ length: 13 }, (_, i) =>
        i < 12 ? 100_000 : 100_000 * (1 - drop),
      );
    const bmw = model({
      id: "bmw/2002tii",
      make: "BMW",
      model: "2002tii",
      auctionVolume: 40,
      priceHistory: fall(0.67),
    });
    expect(isMoverEligible(bmw, 12)).toBe(false);
    expect(isMoverEligible({ ...bmw, auctionVolume: 150 }, 12)).toBe(true);
    // A believable fall stays.
    expect(isMoverEligible({ ...bmw, priceHistory: fall(0.2) }, 12)).toBe(true);
    expect(sanityFloorPercent(12)).toBe(-50);
    expect(sanityFloorPercent(60)).toBeLessThan(sanityFloorPercent(12));
  });

  it("rejects +232% (W140) and +202% (Saab 900) over a year on mid volume", () => {
    const rise = (pct: number) =>
      Array.from({ length: 13 }, (_, i) =>
        i < 12 ? 10_000 : 10_000 * (1 + pct / 100),
      );
    expect(
      isMoverEligible(
        model({ id: "mb/w140", auctionVolume: 60, priceHistory: rise(232) }),
        12,
      ),
    ).toBe(false);
    expect(
      isMoverEligible(
        model({ id: "saab/900", auctionVolume: 60, priceHistory: rise(202) }),
        12,
      ),
    ).toBe(false);
    expect(
      isMoverEligible(
        model({ id: "mb/w140", auctionVolume: 60, priceHistory: rise(232) }),
        36,
      ),
    ).toBe(true);
  });

  it("requires the window's end month to be observed as well as the start", () => {
    const history = Array.from({ length: 24 }, (_, i) => 100 + i);
    const observed = history.map((_, i) => i !== history.length - 1);
    expect(
      isMoverEligible(model({ priceHistory: history, observed }), 12),
    ).toBe(false);
  });

  it("drops motorcycles by default and keeps them on request", () => {
    const crf = model({
      id: "honda/cr-crf",
      make: "Honda",
      model: "CR & CRF",
      yearStart: 1963,
      yearEnd: 2020,
    });
    expect(isMoverEligible(crf, 12)).toBe(false);
    expect(isMoverEligible(crf, 12, { includeNonCollector: true })).toBe(true);
  });

  it("rejects umbrella slugs spanning more than 25 years", () => {
    const amg = model({
      id: "mb/amg",
      make: "Mercedes-Benz",
      model: "AMG",
      yearStart: 1984,
      yearEnd: 2026,
    });
    expect(isMoverEligible(amg, 12)).toBe(false);
    expect(isMoverEligible({ ...amg, yearEnd: 2008 }, 12)).toBe(true);
    expect(isMoverEligible(amg, 12, { includeNonCollector: true })).toBe(true);
  });

  it("requires at least 12 sales in the last year", () => {
    expect(isMoverEligible(model({ auctionVolume: 11 }), 12)).toBe(false);
    expect(isMoverEligible(model({ auctionVolume: 12 }), 12)).toBe(true);
  });

  it("scales the cap with the window", () => {
    expect(sanityCapPercent(3)).toBe(200);
    expect(sanityCapPercent(60)).toBeGreaterThan(sanityCapPercent(12));
  });
});

describe("collector-car default filter", () => {
  const crf = model({
    id: "honda/cr-crf",
    make: "Honda",
    model: "CR & CRF",
    yearStart: 1963,
    yearEnd: 2020,
  });
  const harley = model({
    id: "harley/softail",
    make: "Harley-Davidson",
    model: "Softail",
    auctionVolume: 400,
  });
  const s2000 = model({
    id: "honda/ap1-s2000",
    make: "Honda",
    model: "AP1 S2000",
    yearStart: 1999,
    yearEnd: 2003,
  });

  it("rankByRelevance drops them unless asked", () => {
    expect(
      rankByRelevance([crf, harley, s2000], undefined, NOW).map((m) => m.id),
    ).toEqual(["honda/ap1-s2000"]);
    expect(
      rankByRelevance([crf, harley, s2000], undefined, NOW, {
        includeNonCollector: true,
      }),
    ).toHaveLength(3);
  });

  it("filterToInterests drops them even when the make is followed", () => {
    const interests = { makes: ["Honda"], eras: [] };
    expect(filterToInterests([crf, s2000], interests).map((m) => m.id)).toEqual(
      ["honda/ap1-s2000"],
    );
    expect(filterToInterests([crf, s2000], undefined)).toHaveLength(1);
    expect(
      filterToInterests([crf, s2000], interests, { includeNonCollector: true }),
    ).toHaveLength(2);
  });
});

describe("default suggestions", () => {
  it("drop umbrella slugs but keep them for search", () => {
    const corolla = model({
      id: "toyota/corolla",
      make: "Toyota",
      model: "Corolla",
      yearStart: 1969,
      yearEnd: 2025,
    });
    const ae86 = model({
      id: "toyota/ae86",
      make: "Toyota",
      model: "AE86",
      yearStart: 1983,
      yearEnd: 1987,
    });
    expect(
      rankByRelevance([corolla, ae86], undefined, NOW).map((m) => m.id),
    ).toEqual(["toyota/ae86"]);
    expect(
      rankByRelevance([corolla, ae86], undefined, NOW, {
        includeNonCollector: true,
      }),
    ).toHaveLength(2);
  });

  it("rank a work truck behind a collector car of equal volume", () => {
    const f150 = model({
      id: "ford/f-series-67",
      make: "Ford",
      model: "F-Series (1967-1972)",
      yearStart: 1967,
      yearEnd: 1972,
      auctionVolume: 200,
    });
    const e30 = model({
      id: "bmw/e30",
      make: "BMW",
      model: "E30 M3",
      yearStart: 1986,
      yearEnd: 1991,
      auctionVolume: 150,
    });
    expect(rankByRelevance([f150, e30], undefined, NOW)[0].id).toBe("bmw/e30");
  });
});

/*
 * Real series from model_price_stats (2026-12-09), last 16 months. The Ford GT
 * vanished from the dashboard after "Ford GT +2686%": BaT had filed a $43,000
 * enclosed car trailer under the 2nd-generation GT, alone in its rolling window.
 */
describe("Ford GT and other blue chips", () => {
  const months = (n: number) => Array.from({ length: n }, (_, i) => `M${i}`);
  const gt1History = [
    486002, 484002, 484500, 486000, 502184, 504369, 508000, 542500, 542500, 540000, 588000, 690000,
    715000, 696000, 685500, 675000,
  ];
  const gt1 = model({
    id: "ford/gt",
    make: "Ford",
    model: "GT 1st Generation",
    yearStart: 2005,
    yearEnd: 2006,
    auctionVolume: 43,
    totalSales: 269,
    avgPrice: 675000,
    priceHistory: gt1History,
    monthLabels: months(16),
    observed: gt1History.map(() => true),
    sampleSizes: [8, 14, 13, 15, 14, 13, 11, 6, 6, 7, 7, 11, 9, 15, 14, 13],
  });

  it("puts the Ford GT in movers with a believable one-year change", () => {
    expect(isMoverEligible(gt1, 12)).toBe(true);
    expect(Math.round(changeOver(gt1.priceHistory, 12))).toBe(39);
  });

  it("refuses a change whose starting price is one stray lot", () => {
    // Before is_vehicle_lot: the trailer month, then the GT's real market.
    const history = [813000, 43000, 43000, 755000, 750000, 726010, 750000, 728510, 755000, 755000, 839500, 958000, 958000, 1198000];
    const contaminated = model({
      id: "ford/gt-2nd-generation",
      make: "Ford",
      model: "GT 2nd Generation",
      yearStart: 2017,
      yearEnd: 2022,
      auctionVolume: 13,
      avgPrice: 1198000,
      priceHistory: history,
      monthLabels: months(history.length),
      observed: history.map(() => true),
      sampleSizes: [1, 1, 1, 1, 2, 3, 2, 1, 1, 0, 2, 3, 5, 7],
    });
    expect(Math.round(changeOver(history, 12))).toBe(2686);
    expect(isMoverEligible(contaminated, 12)).toBe(false);
  });

  it("refuses endpoints too thin to rule out a change of mix", () => {
    const sizes = Array(24).fill(8);
    expect(isMoverEligible(model({ sampleSizes: sizes }), 12)).toBe(true);
    sizes[23] = 4;
    expect(isMoverEligible(model({ sampleSizes: sizes }), 12)).toBe(false);
  });

  it("ranks by dollar volume, so a $675k GT outranks a busier $12k sedan", () => {
    const volvo = model({
      id: "volvo/240",
      make: "Volvo",
      model: "240",
      yearStart: 1975,
      yearEnd: 1993,
      auctionVolume: 37,
      avgPrice: 12000,
    });
    expect(rankByRelevance([volvo, gt1], undefined, NOW)[0].id).toBe("ford/gt");
  });

  it("keeps rarely traded blue chips in default lists", () => {
    const blueChips = [
      model({ id: "mercedes-benz/300sl", make: "Mercedes-Benz", model: "300SL Gullwing & Roadster", yearStart: 1954, yearEnd: 1962, auctionVolume: 6, avgPrice: 1401000 }),
      model({ id: "ferrari/f40", make: "Ferrari", model: "F40", yearStart: 1992, yearEnd: 1992, auctionVolume: 0, avgPrice: 2440444 }),
      model({ id: "porsche/carrera-gt", make: "Porsche", model: "Carrera GT", yearStart: 2004, yearEnd: 2005, auctionVolume: 1, avgPrice: 1500000 }),
      model({ id: "mclaren/f1", make: "McLaren", model: "F1", yearStart: 1994, yearEnd: 1998, auctionVolume: 0, avgPrice: 20000000 }),
      gt1,
    ];
    expect(rankByRelevance(blueChips, undefined, NOW)).toHaveLength(blueChips.length);
    expect(filterToInterests(blueChips, { makes: ["Ferrari"], eras: [] }).map((m) => m.id)).toEqual(["ferrari/f40"]);
  });

  it("still drops a decades-wide umbrella slug", () => {
    const amg = model({ id: "mercedes-benz/amg", make: "Mercedes-Benz", model: "AMG", yearStart: 1984, yearEnd: 2026 });
    expect(rankByRelevance([amg], undefined, NOW)).toHaveLength(0);
  });

  it("keeps thinly traded blue chips out of movers rather than quoting noise", () => {
    const thin = model({ id: "mercedes-benz/300sl", auctionVolume: 6, sampleSizes: Array(24).fill(3) });
    expect(isMoverEligible(thin, 12)).toBe(false);
  });
});
