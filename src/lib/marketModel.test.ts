import { describe, expect, it } from "vitest";
import {
  familyName,
  familyOf,
  fillHistory,
  isChangeMeasurable,
  quotedChange,
  MIN_ENDPOINT_SALES,
  MIN_SALES_FOR_RANKING,
  quantile,
  toDormantModel,
  toMarketModel,
  type ModelStatsRow,
} from "@/lib/marketModel";
import { defined } from "@/test/defined";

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

  it("labels months the same way once the label cache is warm", () => {
    fillHistory([1, 1, 1], "2022-10-01");
    const { monthLabels } = fillHistory([1, 1, 1, 1], "2022-09-01");
    expect(monthLabels).toEqual(["Sep 2022", "Oct 2022", "Nov 2022", "Dec 2022"]);
  });

  it("drops sample sizes whose length does not line up with the medians", () => {
    expect(fillHistory([100, 110], "2024-01-01", [5]).sampleSizes).toBeUndefined();
    expect(fillHistory([100, 110], "2024-01-01", null).sampleSizes).toBeUndefined();
  });

  it("reads a non-numeric count as zero sales", () => {
    const counts = [7, "x"];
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
    expect(toMarketModel(row({ monthly_median: null }))).toBeNull();
  });

  it("skips a row with no model name", () => {
    expect(toMarketModel(row({ model: null }))).toBeNull();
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

describe("familyOf", () => {
  const parent = defined(toMarketModel(row({ slug: "lamborghini/aventador", model: "Aventador" })));
  const svj = defined(toMarketModel(
    row({ slug: "lamborghini/aventador-svj", model: "Aventador SVJ", parent_slug: "lamborghini/aventador", monthly_median: [500] }),
  ));
  const sv = defined(toMarketModel(
    row({ slug: "lamborghini/aventador-sv", model: "Aventador SV", parent_slug: "lamborghini/aventador", monthly_median: [400] }),
  ));
  // The 300SL shape from production: the BaT page has no priced row, only variants naming it.
  const gullwing = defined(toMarketModel(
    row({ slug: "mercedes-benz/300sl-gullwing", make: "Mercedes-Benz", model: "300SL Gullwing", parent_slug: "mercedes-benz/300sl", monthly_median: [1_555_500] }),
  ));
  const roadster = defined(toMarketModel(
    row({ slug: "mercedes-benz/300sl-roadster", make: "Mercedes-Benz", model: "300SL Roadster", parent_slug: "mercedes-benz/300sl", monthly_median: [1_300_000] }),
  ));
  const models = [parent, svj, sv, gullwing, roadster];

  it("files a variant under its model, with siblings cheapest first", () => {
    const family = defined(familyOf(svj.id, models));
    expect(family.id).toBe("lamborghini/aventador");
    expect(family.name).toBe("Aventador");
    expect(family.root).toBe(parent);
    expect(family.variants.map((v) => v.id)).toEqual(["lamborghini/aventador-sv", "lamborghini/aventador-svj"]);
  });

  it("is the same family from the model's own page", () => {
    expect(familyOf(parent.id, models)).toEqual(familyOf(svj.id, models));
  });

  it("keeps a model with no variants as a family of one", () => {
    const nsx = defined(toMarketModel(row()));
    expect(familyOf(nsx.id, [nsx])).toEqual({ id: "acura/nsx", name: "NSX", root: nsx, variants: [] });
  });

  it("finds a model with no priced row through the variants that name it", () => {
    const family = defined(familyOf("mercedes-benz/300sl", models));
    expect(family.root).toBeNull();
    expect(family.name).toBe("300SL");
    expect(family.variants.map((v) => v.model)).toEqual(["300SL Roadster", "300SL Gullwing"]);
  });

  it("gives a variant of a model with no row its siblings and the model's page", () => {
    const family = defined(familyOf(gullwing.id, models));
    expect(family.id).toBe("mercedes-benz/300sl");
    expect(family.root).toBeNull();
    expect(family.variants).toHaveLength(2);
  });

  it("is null for a slug that is neither a model nor any variant's parent", () => {
    expect(familyOf("jaguar/xj220", models)).toBeNull();
  });
});

describe("familyName", () => {
  it("takes the words every variant name shares", () => {
    expect(familyName("mercedes-benz/300sl", [{ model: "300SL Gullwing" }, { model: "300SL Roadster" }])).toBe("300SL");
  });

  it("falls back to the slug in title case when the names share nothing", () => {
    const vw = [{ model: "Iltis (Type 183)" }, { model: "Kübelwagen (Type 82)" }, { model: "Schwimmwagen (Type 166)" }];
    expect(familyName("volkswagen/military", vw)).toBe("Military");
  });

  it("keeps model codes upper case in the slug fallback", () => {
    expect(familyName("bmw/e30-m3", [])).toBe("E30 M3");
  });

  it("never takes a whole variant name as the model's", () => {
    expect(familyName("porsche/911-carrera", [{ model: "Carrera" }, { model: "Carrera RS" }])).toBe("911 Carrera");
  });

  it("uses the slug when there is a single variant to go by", () => {
    expect(familyName("volkswagen/military", [{ model: "Iltis (Type 183)" }])).toBe("Military");
  });
});

describe("toDormantModel", () => {
  it("keeps identity and last sale, and no price", () => {
    const m = toDormantModel({
      slug: "volkswagen/schwimmwagen",
      make: "Volkswagen",
      model: "Schwimmwagen (Type 166)",
      year_min: 1944,
      year_max: 1944,
      sales_total: 1,
      last_sale_date: "2020-09-16",
      parent_slug: "volkswagen/military",
    });
    expect(m).toEqual({
      id: "volkswagen/schwimmwagen",
      parentId: "volkswagen/military",
      make: "Volkswagen",
      model: "Schwimmwagen (Type 166)",
      yearStart: 1944,
      yearEnd: 1944,
      totalSales: 1,
      lastSaleDate: "2020-09-16",
    });
    expect(m).not.toHaveProperty("avgPrice");
  });

  it("is null without a row or a name", () => {
    expect(toDormantModel(null)).toBeNull();
    expect(
      toDormantModel({ slug: "x/y", make: null, model: "Y", year_min: null, year_max: null, sales_total: 0, last_sale_date: null }),
    ).toBeNull();
  });
});

describe("isChangeMeasurable", () => {
  const h = [100, 110, 120, 130];
  it("needs MIN_ENDPOINT_SALES at both ends of the window", () => {
    const full = Array(4).fill(MIN_ENDPOINT_SALES);
    expect(isChangeMeasurable({ priceHistory: h, sampleSizes: full }, 3)).toBe(true);
    expect(isChangeMeasurable({ priceHistory: h, sampleSizes: [MIN_ENDPOINT_SALES - 1, 9, 9, 9] }, 3)).toBe(false);
    expect(isChangeMeasurable({ priceHistory: h, sampleSizes: [9, 9, 9, 0] }, 3)).toBe(false);
    // Only the endpoints matter: a thin month inside the window does not.
    expect(isChangeMeasurable({ priceHistory: h, sampleSizes: [9, 1, 1, 9] }, 3)).toBe(true);
  });

  it("refuses a price carried forward at either end", () => {
    expect(isChangeMeasurable({ priceHistory: h, observed: [false, true, true, true] }, 3)).toBe(false);
    expect(isChangeMeasurable({ priceHistory: h, observed: [true, true, true, false] }, 3)).toBe(false);
  });

  it("needs two points, and trusts hand-built models without counts", () => {
    expect(isChangeMeasurable({ priceHistory: [100] }, 12)).toBe(false);
    expect(isChangeMeasurable({ priceHistory: h }, 12)).toBe(true);
  });
});

describe("quotedChange", () => {
  it("is the change over the window, or null when it cannot be quoted", () => {
    const sizes = [9, 9, 9, 9];
    expect(quotedChange({ priceHistory: [100, 110, 120, 150], sampleSizes: sizes }, 3)).toBeCloseTo(50);
    expect(quotedChange({ priceHistory: [100, 110, 120, 150], sampleSizes: [2, 9, 9, 9] }, 3)).toBeNull();
  });
});
