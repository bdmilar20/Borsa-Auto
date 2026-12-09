import { describe, expect, it } from "vitest";
import {
  ALL_MONTHS,
  CHART_RANGES,
  RANGES,
  changeBetween,
  changeOver,
  isRangeKey,
  monthsIn,
  windowOf,
} from "./marketMetrics";

describe("monthsIn", () => {
  it("reads fixed windows from the table", () => {
    expect(monthsIn("1M")).toBe(1);
    expect(monthsIn("3M")).toBe(3);
    expect(monthsIn("1Y")).toBe(12);
    expect(monthsIn("5Y")).toBe(60);
  });

  it("measures YTD from January of the given date's year", () => {
    expect(monthsIn("YTD", new Date(Date.UTC(2026, 2, 15)))).toBe(2);
    expect(monthsIn("YTD", new Date(Date.UTC(2026, 11, 1)))).toBe(11);
    expect(monthsIn("YTD", new Date(Date.UTC(2026, 0, 31)))).toBe(0);
  });

  it("makes All unbounded", () => {
    expect(monthsIn("All")).toBe(Number.MAX_SAFE_INTEGER);
    expect(ALL_MONTHS).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("windowOf with the new ranges", () => {
  const history = Array.from({ length: 30 }, (_, i) => 100 + i);

  it("returns two points for 1M", () => {
    expect(windowOf(history, monthsIn("1M"))).toEqual([128, 129]);
  });

  it("returns January through March for YTD in March", () => {
    const w = windowOf(history, monthsIn("YTD", new Date(Date.UTC(2026, 2, 1))));
    expect(w).toEqual([127, 128, 129]);
  });

  it("returns everything for All", () => {
    expect(windowOf(history, monthsIn("All"))).toEqual(history);
  });
});

describe("changeBetween / changeOver", () => {
  it("agrees with changeOver across a window", () => {
    const history = [100, 110, 120, 150];
    expect(changeOver(history, 3)).toBeCloseTo(changeBetween(100, 150));
    expect(changeOver(history, monthsIn("All"))).toBeCloseTo(50);
  });

  it("is zero without a baseline", () => {
    expect(changeBetween(0, 10)).toBe(0);
    expect(changeOver([5], 3)).toBe(0);
  });
});

describe("range keys", () => {
  it("validates persisted values", () => {
    expect(isRangeKey("YTD")).toBe(true);
    expect(isRangeKey("3Y")).toBe(true);
    expect(isRangeKey("10Y")).toBe(false);
    expect(isRangeKey(null)).toBe(false);
  });

  it("offers every chart range as a valid key", () => {
    for (const key of CHART_RANGES) expect(RANGES.some((r) => r.key === key)).toBe(true);
    expect(CHART_RANGES).not.toContain("3Y");
  });
});
