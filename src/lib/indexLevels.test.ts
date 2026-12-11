import { describe, expect, it } from "vitest";
import { carryLevelsForward, parseLevel } from "@/lib/indexLevels";

describe("parseLevel", () => {
  it("reads numbers and PostgREST's numeric strings", () => {
    expect(parseLevel(101.25)).toBe(101.25);
    expect(parseLevel("91.34")).toBe(91.34);
    expect(parseLevel(" 100 ")).toBe(100);
  });

  it("is null, never 0, for a missing, blank or non-numeric level", () => {
    for (const v of [null, undefined, "", "   ", "n/a", Number.NaN, Number.POSITIVE_INFINITY, true, {}]) {
      expect(parseLevel(v)).toBeNull();
    }
  });

  it("keeps a real zero", () => {
    expect(parseLevel(0)).toBe(0);
    expect(parseLevel("0")).toBe(0);
  });
});

describe("carryLevelsForward", () => {
  const p = (level: number | null, published = true) => ({ level, published });

  it("leaves a series with no gaps untouched", () => {
    const series = [p(100), p(101), p(102)];
    expect(carryLevelsForward(series)).toEqual(series);
  });

  it("fills each gap with the last real level and marks it unpublished, across a run of gaps", () => {
    expect(carryLevelsForward([p(100), p(null), p(null), p(104)])).toEqual([
      p(100),
      p(100, false),
      p(100, false),
      p(104),
    ]);
  });

  it("drops leading gaps and returns nothing for an all-null or empty series", () => {
    expect(carryLevelsForward([p(null), p(100)])).toEqual([p(100)]);
    expect(carryLevelsForward([p(null), p(null)])).toEqual([]);
    expect(carryLevelsForward([])).toEqual([]);
  });

  it("keeps a single point", () => {
    expect(carryLevelsForward([p(100)])).toEqual([p(100)]);
  });

  it("does not change the points it was given", () => {
    const series = [p(100), p(null)];
    carryLevelsForward(series);
    expect(series[1]).toEqual(p(null));
  });
});
