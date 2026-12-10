import { describe, expect, it } from "vitest";
import { toPercentChange } from "@/lib/marketMetrics";
import {
  alignedChartRows,
  familyRoot,
  fillHistory,
  MIN_ENDPOINT_SALES,
  MIN_SALES_FOR_RANKING,
  quantile,
  toMarketModel,
  type ModelStatsRow,
} from "@/lib/marketModel";

const row = (overrides: Partial<ModelStatsRow> = {}): ModelStatsRow => ({
  slug: "acura/nsx",
  make: "Acura",
  model: "NSX",
  year_min: 1991,
  year_max: 2005,
  sales_total: 40,
  sales_12m: 10,
  last_sale_date: "2026-11-30",
  first_month: "2022-01-01",
  monthly_median: [null, null, 100, null, 120],
  ...overrides,
});

describe("fillHistory", () => {
  it("drops months before the first sale and carries gaps forward", () => {
    const { priceHistory, monthLabels } = fillHistory([null, null, 100, null, 120], "2022-01-01");
    expect(priceHistory).toEqual([100, 100, 120]);
    expect(monthLabels).toEqual(["Mar 2022", "Apr 2022", "May 2022"]);
  });

  it("marks carried-forward months as not observed", () => {
    expect(fillHistory([null, null, 100, null, 120], "2022-01-01").observed).toEqual([true, false, true]);
  });

  it("returns nothing for a model with no priced month", () => {
    expect(fillHistory([null, null], "2022-01-01").priceHistory).toEqual([]);
  });
});

describe("toMarketModel", () => {
  it("uses the latest point as the headline price", () => {
    const m = toMarketModel(row());
    expect(m?.avgPrice).toBe(120);
    expect(m?.id).toBe("acura/nsx");
    expect(m?.auctionVolume).toBe(10);
    expect(m?.observed).toEqual([true, false, true]);
  });

  it("ranks movers from 12 sales a year and 5 sales behind each endpoint", () => {
    expect(MIN_SALES_FOR_RANKING).toBe(12);
    expect(MIN_ENDPOINT_SALES).toBe(5);
  });

  it("aligns sample sizes with the trimmed history and zeroes carried months", () => {
    const m = toMarketModel(row({ monthly_median: [null, null, 100, null, 120], monthly_count: [0, 0, 4, 9, 6] }));
    expect(m?.sampleSizes).toEqual([4, 0, 6]);
  });

  it("leaves sample sizes out when the row has none", () => {
    expect(toMarketModel(row())?.sampleSizes).toBeUndefined();
  });

  it("skips models without prices or names", () => {
    expect(toMarketModel(row({ monthly_median: [null] }))).toBeNull();
    expect(toMarketModel(row({ make: null }))).toBeNull();
  });
});

describe("alignedChartRows", () => {
  it("right-aligns a shorter history instead of zero-filling it", () => {
    const long = toMarketModel(row({ slug: "a/long", monthly_median: [100, 110, 120] }))!;
    const short = toMarketModel(row({ slug: "a/short", monthly_median: [null, null, 50] }))!;
    const rows = alignedChartRows([long, short], 12);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ label: "Jan 2022", "a/long": 100 });
    expect(rows[2]).toEqual({ label: "Mar 2022", "a/long": 120, "a/short": 50 });
  });
});

describe("quantile", () => {
  it("interpolates between neighbours", () => {
    expect(quantile([40, 10, 30, 20], 0.5)).toBe(25);
    expect(quantile([], 0.5)).toBeNull();
  });
});

describe("fillHistory edge cases", () => {
  it.for([
    { name: "an empty array", medians: [], prices: [] },
    { name: "only nulls", medians: [null, null, null], prices: [] },
    { name: "zeros before the first sale count as no sale", medians: [0, 0, 90], prices: [90] },
    { name: "a single priced month", medians: [null, 75], prices: [75] },
    { name: "a zero after the first sale is a gap, carried forward", medians: [100, 0, 110], prices: [100, 100, 110] },
    { name: "trailing gaps carry the last price to the current month", medians: [100, 120, null, null], prices: [100, 120, 120, 120] },
    { name: "a long gap carries one price, never a slope", medians: [100, null, null, null, 200], prices: [100, 100, 100, 100, 200] },
  ])("$name", ({ medians, prices }) => {
    const { priceHistory, monthLabels, observed } = fillHistory(medians, "2024-01-01");
    expect(priceHistory).toEqual(prices);
    expect(monthLabels).toHaveLength(prices.length);
    expect(observed).toHaveLength(prices.length);
  });

  it("never produces a price that was not in the input", () => {
    const medians = [null, 100, null, 130, null, null, 90, null];
    const real = new Set(medians.filter((v) => v != null));
    for (const p of fillHistory(medians, "2024-01-01").priceHistory) expect(real.has(p)).toBe(true);
  });

  it("labels months across a year boundary", () => {
    const { monthLabels } = fillHistory([null, 10, 20, 30, 40], "2022-10-01");
    expect(monthLabels).toEqual(["Nov 2022", "Dec 2022", "Jan 2023", "Feb 2023"]);
  });

  it("drops sample sizes whose length does not line up with the medians", () => {
    expect(fillHistory([100, 110], "2024-01-01", [5]).sampleSizes).toBeUndefined();
    expect(fillHistory([100, 110], "2024-01-01", null).sampleSizes).toBeUndefined();
  });

  it("reads a non-numeric count as zero sales", () => {
    const counts = [7, "x" as unknown as number];
    expect(fillHistory([100, 110], "2024-01-01", counts).sampleSizes).toEqual([7, 0]);
  });
});

describe("toMarketModel mapping", () => {
  it("maps every field the panels read", () => {
    expect(
      toMarketModel(
        row({
          slug: "lamborghini/aventador-svj",
          make: "Lamborghini",
          model: "Aventador SVJ",
          year_min: 2019,
          year_max: 2022,
          sales_total: 31,
          sales_12m: 8,
          last_sale_date: "2026-11-02",
          first_month: "2026-09-01",
          monthly_median: [500000, null, 520000],
          monthly_count: [6, 0, 7],
          parent_slug: "lamborghini/aventador",
        }),
      ),
    ).toEqual({
      id: "lamborghini/aventador-svj",
      parentId: "lamborghini/aventador",
      make: "Lamborghini",
      model: "Aventador SVJ",
      yearStart: 2019,
      yearEnd: 2022,
      avgPrice: 520000,
      auctionVolume: 8,
      totalSales: 31,
      lastSaleDate: "2026-11-02",
      priceHistory: [500000, 500000, 520000],
      monthLabels: ["Sep 2026", "Oct 2026", "Nov 2026"],
      observed: [true, false, true],
      sampleSizes: [6, 0, 7],
    });
  });

  it("leaves parentId out for a model that is not a variant", () => {
    expect(toMarketModel(row({ parent_slug: null }))?.parentId).toBeUndefined();
  });

  it("falls back to year 0 when the run is unknown", () => {
    const m = toMarketModel(row({ year_min: null, year_max: null }));
    expect([m?.yearStart, m?.yearEnd]).toEqual([0, 0]);
  });

  it("handles a missing median array", () => {
    expect(toMarketModel(row({ monthly_median: null as unknown as number[] }))).toBeNull();
  });

  it("skips a row with no model name", () => {
    expect(toMarketModel(row({ model: null }))).toBeNull();
  });
});

describe("alignedChartRows edge cases", () => {
  it("returns nothing for no models", () => {
    expect(alignedChartRows([], 12)).toEqual([]);
  });

  it("windows every series to the same months", () => {
    const m = toMarketModel(row({ monthly_median: [100, 110, 120, 130] }))!;
    expect(alignedChartRows([m], 1).map((r) => r["acura/nsx"])).toEqual([120, 130]);
  });

  it("applies the transform per window, so each series rebases at the window start", () => {
    const m = toMarketModel(row({ monthly_median: [100, 200, 300] }))!;
    expect(alignedChartRows([m], 1, toPercentChange).map((r) => r["acura/nsx"])).toEqual([0, 50]);
  });

  it("rounds to two decimals", () => {
    const m = toMarketModel(row({ monthly_median: [3, 4] }))!;
    expect(alignedChartRows([m], 1, toPercentChange)[1]["acura/nsx"]).toBe(33.33);
  });
});

describe("quantile edge cases", () => {
  it.for([
    { values: [42], q: 0.9, expected: 42 },
    { values: [30, 10, 20], q: 0, expected: 10 },
    { values: [30, 10, 20], q: 1, expected: 30 },
    { values: [10, 20, 30, 40, 50], q: 0.25, expected: 20 },
  ])("q=$q of $values is $expected", ({ values, q, expected }) => {
    expect(quantile(values, q)).toBe(expected);
  });

  it("does not sort the caller's array", () => {
    const values = [3, 1, 2];
    quantile(values, 0.5);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe("familyRoot", () => {
  const parent = toMarketModel(row({ slug: "lamborghini/aventador", model: "Aventador" }))!;
  const variant = toMarketModel(row({ slug: "lamborghini/aventador-svj", parent_slug: "lamborghini/aventador" }))!;

  it("files a variant under its model", () => {
    expect(familyRoot(variant, [parent, variant])).toBe(parent);
  });

  it("is the model itself when it has no parent", () => {
    expect(familyRoot(parent, [parent, variant])).toBe(parent);
  });

  it("falls back to the variant when its parent is not loaded", () => {
    expect(familyRoot(variant, [variant])).toBe(variant);
  });
});
