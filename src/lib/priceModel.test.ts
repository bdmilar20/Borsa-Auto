import { describe, expect, it } from "vitest";
import {
  estimatePrice,
  formatEffect,
  hasOwnMileage,
  isSignificant,
  pctEffect,
  perDoubling,
  toModelDrivers,
  toPriceModelTerms,
  varies,
  type ModelDrivers,
  type PriceModelTerms,
} from "./priceModel";

// The weights production fitted on 2026-12-09, rounded.
const terms: PriceModelTerms = toPriceModelTerms([
  { term: "manual", coef: 0.0854, se: 0.0035, n: 44951 },
  { term: "no_reserve", coef: -0.3143, se: 0.0027, n: 75299 },
  { term: "one_owner", coef: -0.0458, se: 0.0059, n: 6531 },
  { term: "long_owned", coef: -0.1184, se: 0.0073, n: 4388 },
  { term: "foreign_spec", coef: 0.0381, se: 0.0117, n: 1869 },
  { term: "model_year", coef: 0.0137, se: 0.0003, n: 178952 },
  { term: "mileage", coef: -0.19, se: 0.0014, n: 68649 },
]);

const drivers: ModelDrivers = {
  slug: "porsche/993",
  nSales: 900,
  nMiles: 306,
  refMiles: 46000,
  mileageRaw: -0.221,
  mileageElasticity: -0.22,
  shares: { manual: 0.6, one_owner: 0.05, long_owned: 0.04, no_reserve: 0.3, foreign_spec: 0.02 },
  meanYear: 1996.5,
};

describe("toPriceModelTerms", () => {
  it("keys rows by term and drops terms the client does not know", () => {
    const t = toPriceModelTerms([
      { term: "manual", coef: 0.1, se: 0.01, n: 5 },
      { term: "paint_colour", coef: 0.5, se: 0.01, n: 5 },
    ]);
    expect(Object.keys(t)).toEqual(["manual"]);
  });

  it("drops a row whose numbers did not survive JSON", () => {
    const t = toPriceModelTerms([{ term: "manual", coef: Number.NaN, se: 0.01, n: 5 }]);
    expect(t.manual).toBeUndefined();
  });
});

describe("toModelDrivers", () => {
  it("is null when the model has no row", () => {
    expect(toModelDrivers(null)).toBeNull();
  });

  it("maps shares by attribute and keeps a missing odometer null", () => {
    const d = toModelDrivers({
      slug: "ferrari/f40",
      n_sales: 4,
      n_miles: 0,
      ref_miles: null,
      mileage_raw: null,
      mileage_elasticity: -0.19,
      share_manual: 1,
      share_one_owner: 0,
      share_long_owned: 0,
      share_no_reserve: 0,
      share_foreign_spec: 0.25,
      mean_year: 1991,
    });
    expect(d?.refMiles).toBeNull();
    expect(d?.shares.foreign_spec).toBe(0.25);
  });
});

describe("estimatePrice", () => {
  it("is the median itself when nothing about the car is specified", () => {
    expect(estimatePrice(100_000, terms, drivers, {})).toBe(100_000);
  });

  it("is the median at the model's own typical mileage and year", () => {
    const p = estimatePrice(100_000, terms, drivers, { miles: 46000, year: 1996.5 });
    expect(p).toBeCloseTo(100_000, 6);
  });

  it("moves a flag by its distance from the model's mix, not the whole weight", () => {
    // 60% of 993s are manual, so a manual one is 0.4 of the weight above the median.
    const manual = estimatePrice(100_000, terms, drivers, { flags: { manual: true } });
    expect(manual).toBeCloseTo(100_000 * Math.exp(0.0854 * 0.4), 6);
    const auto = estimatePrice(100_000, terms, drivers, { flags: { manual: false } });
    expect(auto).toBeLessThan(100_000);
  });

  it("prices half the typical mileage above the median by the model's own elasticity", () => {
    const p = estimatePrice(100_000, terms, drivers, { miles: 23000 });
    expect(p / 100_000).toBeCloseTo(2 ** 0.22, 6);
  });

  it("ignores mileage for a model without enough odometer readings of its own", () => {
    const thin = { ...drivers, nMiles: 3 };
    expect(estimatePrice(100_000, terms, thin, { miles: 500 })).toBe(100_000);
  });

  it("never lets more miles raise the price, even when a thin model's fit says so", () => {
    const backwards = { ...drivers, mileageElasticity: 0.15 };
    expect(estimatePrice(100_000, terms, backwards, { miles: 200_000 })).toBe(100_000);
  });

  it("reads delivery-mile odometers as the floor rather than log(0)", () => {
    const zero = estimatePrice(100_000, terms, drivers, { miles: 0 });
    const floor = estimatePrice(100_000, terms, drivers, { miles: 100 });
    expect(zero).toBe(floor);
    expect(Number.isFinite(zero)).toBe(true);
  });

  it("adds a newer model year at the year weight", () => {
    const p = estimatePrice(100_000, terms, drivers, { year: 1997.5 });
    expect(p).toBeCloseTo(100_000 * Math.exp(0.0137), 6);
  });
});

describe("display helpers", () => {
  it("turns log points into a percentage", () => {
    expect(pctEffect(0.0854)).toBeCloseTo(0.0892, 3);
  });

  it("states mileage per doubling, and a positive elasticity as no effect", () => {
    expect(perDoubling(-0.19)).toBeCloseTo(-0.123, 3);
    expect(perDoubling(0.2)).toBe(0);
  });

  it("calls a weight significant only when it is twice its standard error", () => {
    expect(isSignificant({ term: "manual", coef: 0.0854, se: 0.0035, n: 1 })).toBe(true);
    expect(isSignificant({ term: "foreign_spec", coef: 0.01, se: 0.0117, n: 1 })).toBe(false);
  });

  it("offers mileage only where the model has its own readings", () => {
    expect(hasOwnMileage(drivers)).toBe(true);
    expect(hasOwnMileage({ ...drivers, mileageRaw: null })).toBe(false);
  });

  it("offers a toggle only for an attribute that varies within the model", () => {
    expect(varies(0.6, 100)).toBe(true);
    expect(varies(1, 100)).toBe(false);
    expect(varies(0, 100)).toBe(false);
  });

  it("needs five sales on each side, so one misfiled car cannot add a toggle", () => {
    // One manual car among 50 paddle-shift sales.
    expect(varies(1 / 50, 50)).toBe(false);
    expect(varies(5 / 50, 50)).toBe(true);
    expect(varies(0.9, 20)).toBe(false);
  });

  it("formats effects with a real minus sign", () => {
    expect(formatEffect(0.0892)).toBe("+8.9%");
    expect(formatEffect(-0.27)).toBe("−27%");
    expect(formatEffect(0.0001)).toBe("0%");
  });
});
