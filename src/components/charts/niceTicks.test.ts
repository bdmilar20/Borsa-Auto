import { describe, expect, it } from "vitest";
import { decimalsForStep, logTicks, niceTicks, tickStep } from "./niceTicks";
import { INDEX_FORMAT, PERCENT_FORMAT, USD_FORMAT } from "./adapters";
import { defined } from "@/test/defined";

describe("axis labels follow the tick step", () => {
  it("never repeats a label on a zoomed index span", () => {
    const ticks = niceTicks(103.2, 104.8);
    const step = tickStep(ticks);
    const axisAt = defined(INDEX_FORMAT.axisAt);
    const labels = ticks.map((v) => axisAt(v, step));
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.join(" ")).toMatch(/\.\d/);
  });

  it("keeps a wide index span whole", () => {
    expect(defined(INDEX_FORMAT.axisAt)(105, 5)).toBe("105");
  });

  it("prints dollars in full when the step is under a thousand", () => {
    const ticks = niceTicks(85_100, 85_700);
    const step = tickStep(ticks);
    const axisAt = defined(USD_FORMAT.axisAt);
    const labels = ticks.map((v) => axisAt(v, step));
    expect(new Set(labels).size).toBe(labels.length);
    expect(defined(USD_FORMAT.axisAt)(85_000, 20_000)).toBe("$85k");
    expect(defined(USD_FORMAT.axisAt)(1_500_000, 500_000)).toBe("$1.5M");
  });

  it("adds decimals to percent labels on a narrow span", () => {
    const ticks = niceTicks(-0.4, 0.9);
    const step = tickStep(ticks);
    const labels = ticks.map((v) => defined(PERCENT_FORMAT.axisAt)(v, step));
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("niceTicks", () => {
  it("brackets the data with round values", () => {
    const t = niceTicks(61_300, 89_500);
    expect(t[0]).toBeLessThanOrEqual(61_300);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(89_500);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.length).toBeLessThanOrEqual(7);
  });

  it("includes zero when the data spans it", () => {
    expect(niceTicks(-12, 48)).toContain(0);
  });

  it("widens a flat series", () => {
    const t = niceTicks(100, 100);
    expect(t.length).toBeGreaterThan(1);
    expect(t[0]).toBeLessThan(100);
  });
});

describe("decimalsForStep", () => {
  it("adds decimals as the step shrinks", () => {
    expect(decimalsForStep(5)).toBe(0);
    expect(decimalsForStep(0.5)).toBe(1);
    expect(decimalsForStep(0.25)).toBe(2);
  });
});

describe("logTicks", () => {
  it("brackets the data with the 1-2-5 sequence", () => {
    expect(logTicks(42_000, 180_000)).toEqual([20_000, 50_000, 100_000, 200_000]);
    expect(logTicks(8_000, 1_200_000)).toEqual([5_000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000]);
  });

  it("falls back to linear ticks on a narrow range", () => {
    const ticks = logTicks(85_000, 95_000);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks[0]).toBeLessThanOrEqual(85_000);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(95_000);
  });

  it("survives empty or non-positive input", () => {
    expect(logTicks(0, 10)).toEqual([1, 10]);
    expect(logTicks(Number.NaN, 10)).toEqual([1, 10]);
  });
});
