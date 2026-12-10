import { describe, expect, it } from "vitest";
import {
  ALL_MONTHS,
  CHART_RANGES,
  RANGES,
  changeBetween,
  changeOver,
  formatPct,
  formatUsd,
  formatUsdCompact,
  isRangeKey,
  monthsIn,
  rangeLabel,
  sharedDomain,
  toPercentChange,
  windowOf,
  type RangeKey,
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

// ---------------------------------------------------------------------------
// Edge cases. Fixtures are hand-built so every expected value is exact.
// ---------------------------------------------------------------------------

/** 61 monthly points, 100 → 160: exactly five years of movement. */
const fiveYears = Array.from({ length: 61 }, (_, i) => 100 + i);

describe("windowOf at the boundaries", () => {
  it.for([
    { name: "empty history, any window", history: [], months: 12, expected: [] },
    { name: "one point, any window", history: [7], months: 12, expected: [7] },
    { name: "one point, zero months", history: [7], months: 0, expected: [7] },
    { name: "zero months keeps only the latest point", history: [1, 2, 3], months: 0, expected: [3] },
    { name: "months = length - 1 is the whole history", history: [1, 2, 3], months: 2, expected: [1, 2, 3] },
    { name: "months = length never reads past the start", history: [1, 2, 3], months: 3, expected: [1, 2, 3] },
    { name: "a window longer than the history is clamped", history: [1, 2, 3], months: 600, expected: [1, 2, 3] },
  ])("$name", ({ history, months, expected }) => {
    expect(windowOf(history, months)).toEqual(expected);
  });

  it("never mutates the history it slices", () => {
    const history = [1, 2, 3, 4];
    windowOf(history, 1).push(99);
    expect(history).toEqual([1, 2, 3, 4]);
  });

  it.for([
    { key: "3M", points: 4, first: 157 },
    { key: "6M", points: 7, first: 154 },
    { key: "1Y", points: 13, first: 148 },
    { key: "3Y", points: 37, first: 124 },
    { key: "5Y", points: 61, first: 100 },
    { key: "All", points: 61, first: 100 },
  ] satisfies { key: RangeKey; points: number; first: number }[])(
    "$key is the baseline plus one point per month ($points points)",
    ({ key, points, first }) => {
      const w = windowOf(fiveYears, monthsIn(key));
      expect(w).toHaveLength(points);
      expect(w[0]).toBe(first);
      expect(w[w.length - 1]).toBe(160);
    },
  );

  it("YTD in December covers January through December", () => {
    const w = windowOf(fiveYears, monthsIn("YTD", new Date(Date.UTC(2026, 11, 10))));
    expect(w).toHaveLength(12);
  });
});

describe("changeOver edge cases", () => {
  it.for([
    { name: "empty history", history: [], months: 12, expected: 0 },
    { name: "one point", history: [100], months: 12, expected: 0 },
    { name: "zero months", history: [100, 200], months: 0, expected: 0 },
    { name: "zero baseline", history: [0, 50, 100], months: 2, expected: 0 },
    { name: "flat", history: [80, 80, 80], months: 2, expected: 0 },
    { name: "a decline", history: [200, 150], months: 1, expected: -25 },
    { name: "a doubling", history: [50, 75, 100], months: 2, expected: 100 },
    { name: "baseline is the window's first point, not the history's", history: [10, 100, 110], months: 1, expected: 10 },
  ])("$name → $expected%", ({ history, months, expected }) => {
    expect(changeOver(history, months)).toBeCloseTo(expected, 10);
  });

  it("reads a carried-forward gap as no change, not a drop", () => {
    // fillHistory repeats the last price over months without sales.
    expect(changeOver([120, 120, 120], 2)).toBe(0);
  });

  it("agrees with the window it was measured over", () => {
    for (const key of CHART_RANGES) {
      const w = windowOf(fiveYears, monthsIn(key, new Date(Date.UTC(2026, 5, 1))));
      expect(changeOver(fiveYears, monthsIn(key, new Date(Date.UTC(2026, 5, 1))))).toBeCloseTo(
        changeBetween(w[0], w[w.length - 1]),
      );
    }
  });
});

describe("toPercentChange", () => {
  it("rebases to the first point", () => {
    expect(toPercentChange([50, 75, 25])).toEqual([0, 50, -50]);
  });

  it("is flat zero without a baseline", () => {
    expect(toPercentChange([0, 10, 20])).toEqual([0, 0, 0]);
    expect(toPercentChange([])).toEqual([]);
  });
});

describe("sharedDomain", () => {
  it.for([
    { name: "spans every series", series: [[1, 5], [-3, 2]], expected: [-3, 5] },
    { name: "pads a single value so the axis has height", series: [[4]], expected: [3, 5] },
    { name: "defaults when there is nothing to plot", series: [[], []], expected: [0, 1] },
  ])("$name", ({ series, expected }) => {
    expect(sharedDomain(series)).toEqual(expected);
  });
});

describe("rangeLabel", () => {
  it("spells every range out for prose", () => {
    for (const { key, label } of RANGES) expect(rangeLabel(key)).toBe(label);
    expect(rangeLabel("YTD")).toBe("year to date");
  });
});

describe("formatting", () => {
  it.for([
    [0, "$0"],
    [89_500, "$89,500"],
    [1_234_567.6, "$1,234,568"],
  ] as const)("formatUsd(%s) = %s", ([value, expected]) => {
    expect(formatUsd(value)).toBe(expected);
  });

  it.for([
    [950, "$950"],
    [1_000, "$1k"],
    [89_500, "$90k"],
    [1_000_000, "$1.0M"],
    [6_825_000, "$6.8M"],
    [12_500_000, "$13M"],
  ] as const)("formatUsdCompact(%s) = %s", ([value, expected]) => {
    expect(formatUsdCompact(value)).toBe(expected);
  });

  it.for([
    [8.163, "+8.2%"],
    [0, "+0.0%"],
    [-5.94, "−5.9%"],
  ] as const)("formatPct(%s) = %s, with a true minus sign", ([value, expected]) => {
    expect(formatPct(value)).toBe(expected);
  });
});
