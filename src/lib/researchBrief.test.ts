import { describe, expect, it } from "vitest";
import type { MarketModel } from "./marketModel";
import { defined } from "@/test/defined";
import {
  asOfMonth,
  briefMovers,
  briefPath,
  groupStats,
  indexTrend,
  isIndexReliable,
  medianChange,
  monthlyVolume,
  toTopSales,
  pointsUpTo,
  scopeSlug,
  toBandCounts,
  truncateTo,
  volumeChange,
  type IndexPoint,
  type StatsRow,
  groupMakeIndex,
} from "./researchBrief";

const row = (over: Partial<StatsRow>): StatsRow => ({
  period: "month",
  period_start: "2026-11-01",
  period_end: "2026-11-01",
  kind: "make",
  key: "Porsche",
  sold: 100,
  bid_to: 25,
  median_price: 60000,
  sold_usd: 9_000_000,
  models: 40,
  ...over,
});

describe("scope URLs", () => {
  it("slugs keys the way the routes expect", () => {
    expect(scopeSlug("Mercedes-Benz")).toBe("mercedes-benz");
    expect(scopeSlug("Blue Chip")).toBe("blue-chip");
    expect(scopeSlug("Citroën")).toBe("citroen");
  });

  it("puts the market brief under its month", () => {
    expect(briefPath({ kind: "market", key: "all" }, "2026-11-01")).toBe("/research/market/2026-11");
    expect(briefPath({ kind: "make", key: "Land Rover" })).toBe("/research/make/land-rover");
  });
});

describe("groupStats", () => {
  it("splits periods per scope, sorts months and derives sell-through", () => {
    const g = groupStats([
      row({ period_start: "2026-10-01", period_end: "2026-10-01" }),
      row({}),
      row({ period: "ttm", period_start: "2025-12-01", period_end: "2026-11-01", sold: 300, bid_to: 100 }),
      row({ period: "prior_ttm", period_start: "2024-12-01", period_end: "2025-11-01" }),
      row({ kind: "segment", key: "Blue Chip" }),
    ]);
    const p = defined(g.get("make:Porsche"));
    expect(p.months.map((m) => m.start)).toEqual(["2026-10-01", "2026-11-01"]);
    expect(defined(p.ttm).sellThrough).toBe(75);
    expect(defined(p.priorTtm).sold).toBe(100);
    expect(defined(g.get("segment:Blue Chip")).months).toHaveLength(1);
    expect(asOfMonth(g.values())).toBe("2026-11-01");
  });

  it("reads numeric strings and treats a missing median as unknown", () => {
    const g = groupStats([row({ median_price: "61000", sold_usd: null })]);
    const m = defined(defined(g.get("make:Porsche")).months[0]);
    expect(m.median).toBe(61000);
    expect(m.soldUsd).toBe(0);
    expect(defined(defined(groupStats([row({ median_price: null })]).get("make:Porsche")).months[0]).median).toBeNull();
  });

  it("falls back to last month when no ttm row exists", () => {
    expect(asOfMonth([], new Date("2026-12-10T00:00:00Z"))).toBe("2026-11-01");
  });
});

describe("monthlyVolume", () => {
  it("zero-fills months with no sales from 2020 to the as-of month", () => {
    const g = groupStats([row({ period_start: "2020-02-01", sold: 7 })]);
    const v = monthlyVolume(g.get("make:Porsche"), "2020-04-01");
    expect(v).toEqual([
      { t: "2020-01-01", v: 0 },
      { t: "2020-02-01", v: 7 },
      { t: "2020-03-01", v: 0 },
      { t: "2020-04-01", v: 0 },
    ]);
  });
});

describe("comparisons", () => {
  const cur = { period: "ttm" as const, start: "", end: "", sold: 120, bidTo: 0, sellThrough: 100, median: 110, soldUsd: 0, models: 1 };
  it("derives volume and median changes when both sides are deep enough", () => {
    expect(volumeChange(cur, { ...cur, sold: 100 })).toBeCloseTo(20);
    expect(medianChange(cur, { ...cur, median: 100 })).toBeCloseTo(10);
  });
  it("refuses a comparison against a thin period", () => {
    expect(volumeChange(cur, { ...cur, sold: 29 })).toBeNull();
    expect(medianChange({ ...cur, sold: 10 }, cur)).toBeNull();
  });
});

const months = (n: number, start = "2020-01-01"): string[] => {
  const [y, m] = start.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 10));
};

const series = (levels: number[], constituents = 20, published = true): IndexPoint[] =>
  months(levels.length).map((month, i) => ({ month, level: levels[i], constituents, published, provisional: false }));

describe("index", () => {
  it("is reliable only when every month of the last year published with a deep basket", () => {
    const deep = series(Array.from({ length: 24 }, () => 100));
    expect(isIndexReliable(deep)).toBe(true);
    expect(isIndexReliable(series(Array.from({ length: 24 }, () => 100), 14))).toBe(false);
    const gap = deep.map((p, i) => (i === 20 ? { ...p, published: false } : p));
    expect(isIndexReliable(gap)).toBe(false);
    // A thin month before the last twelve does not count against it.
    const oldGap = deep.map((p, i) => (i === 2 ? { ...p, constituents: 3 } : p));
    expect(isIndexReliable(oldGap)).toBe(true);
    expect(isIndexReliable(series([100, 101]))).toBe(false);
  });

  it("measures 1Y and 5Y from the history through changeOver", () => {
    const levels = Array.from({ length: 61 }, (_, i) => 100 + i);
    const t = defined(indexTrend(series(levels)));
    expect(t.level).toBe(160);
    expect(t.change1y).toBeCloseTo(((160 - 148) / 148) * 100);
    expect(t.change5y).toBeCloseTo(60);
    expect(defined(indexTrend(series(levels.slice(0, 12)))).change1y).toBeNull();
  });

  it("cuts the history at the brief's month", () => {
    const pts = series([100, 101, 102, 103]);
    expect(pointsUpTo(pts, "2020-02-01").map((p) => p.level)).toEqual([100, 101]);
  });
});

const model = (over: Partial<MarketModel>): MarketModel => {
  const labels = ["Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026"];
  return {
    id: "porsche/911",
    make: "Porsche",
    model: "911",
    yearStart: 1990,
    yearEnd: 1998,
    avgPrice: 0,
    auctionVolume: 60,
    totalSales: 600,
    lastSaleDate: "2026-12-01",
    priceHistory: [100, 100, 100, 100, 999],
    monthLabels: labels,
    observed: labels.map(() => true),
    sampleSizes: labels.map(() => 10),
    ...over,
  };
};

describe("movers", () => {
  it("never reads past the as-of month", () => {
    const t = defined(truncateTo(model({}), "2026-11-01"));
    expect(t.priceHistory).toEqual([100, 100, 100, 100]);
    expect(t.monthLabels.slice(-1)[0]).toBe("Nov 2026");
    expect(t.sampleSizes).toHaveLength(4);
    expect(truncateTo(model({}), "2019-01-01")).toBeNull();
  });

  it("ranks risers and fallers separately, from eligible models only", () => {
    const up = model({ id: "a/up", model: "Up", priceHistory: [100, 100, 100, 130, 1] });
    const down = model({ id: "a/down", model: "Down", priceHistory: [100, 100, 100, 80, 1] });
    const thin = model({ id: "a/thin", model: "Thin", priceHistory: [100, 100, 100, 200, 1], sampleSizes: [10, 10, 10, 2, 2] });
    // Passes the dashboard's five-sale floor, not the brief's ten.
    const shallow = model({ id: "a/shallow", model: "Shallow", priceHistory: [100, 100, 100, 150, 1], sampleSizes: [7, 7, 7, 9, 9] });
    const rare = model({ id: "a/rare", model: "Rare", priceHistory: [100, 100, 100, 150, 1], auctionVolume: 20 });
    const { gainers, losers } = briefMovers([up, down, thin, shallow, rare], "2026-11-01", 3);
    expect(gainers.map((g) => g.model.id)).toEqual(["a/up"]);
    expect(gainers[0].change).toBeCloseTo(30);
    expect(losers.map((l) => l.model.id)).toEqual(["a/down"]);
  });
});

describe("price bands", () => {
  it("fills all eight bands, zero where no row exists", () => {
    const counts = toBandCounts([{ band: 2, sold: 40 }, { band: 0, sold: 10 }, { band: 7, sold: 1 }]);
    expect(counts).toEqual([10, 0, 40, 0, 0, 0, 0, 1]);
  });
});

describe("top sales", () => {
  const row = { period: "month", period_start: "2026-11-01", kind: "market", key: "all", rank: 1, id: 1, slug: null, title: null, url: null, price: 1, sold_date: null };
  it.each([
    [{ year: 2006, make: "Ford", model: "Ford GT Heritage Edition" }, "2006 Ford GT Heritage Edition"],
    [{ year: 1973, make: "Porsche", model: "911 Carrera RS 2.7" }, "1973 Porsche 911 Carrera RS 2.7"],
    [{ year: 1990, make: "Ford", model: "Fordson Tractor" }, "1990 Ford Fordson Tractor"],
    [{ year: null, make: null, model: null }, "Unnamed lot"],
  ])("names %j as %s", (fields, name) => {
    expect(toTopSales([{ ...row, ...fields } as never])[0].name).toBe(name);
  });
});

describe("groupMakeIndex", () => {
  const ix = (make: string, month: string, level: number | string | null) => ({
    make,
    month_start: month,
    level,
    constituents: 12,
    window_sales: 100,
    published: true,
    provisional: false,
  });

  it("groups by make in month order, reading string levels", () => {
    const out = groupMakeIndex([ix("Porsche", "2020-02-01", "101.5"), ix("BMW", "2020-01-01", 90), ix("Porsche", "2020-01-01", "100")]);
    expect(out.get("Porsche")?.map((p) => [p.month, p.level])).toEqual([
      ["2020-01-01", 100],
      ["2020-02-01", 101.5],
    ]);
    expect(out.get("BMW")).toHaveLength(1);
  });

  it("carries a null month forward as unpublished instead of plotting 0", () => {
    const points = groupMakeIndex([ix("Lotus", "2020-01-01", "100"), ix("Lotus", "2020-02-01", null), ix("Lotus", "2020-03-01", "95")]).get("Lotus");
    expect(points?.map((p) => p.level)).toEqual([100, 100, 95]);
    expect(points?.[1].published).toBe(false);
  });

  it("leaves out a make whose every month is null, and leading nulls of the rest", () => {
    const out = groupMakeIndex([ix("Ariel", "2020-01-01", null), ix("Jaguar", "2020-01-01", null), ix("Jaguar", "2020-02-01", "100")]);
    expect(out.has("Ariel")).toBe(false);
    expect(out.get("Jaguar")?.map((p) => p.month)).toEqual(["2020-02-01"]);
  });
});
