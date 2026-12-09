import { describe, expect, it } from "vitest";
import {
  alignedChartRows,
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
