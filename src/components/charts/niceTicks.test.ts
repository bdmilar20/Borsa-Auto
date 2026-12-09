import { describe, expect, it } from "vitest";
import { decimalsForStep, niceTicks, tickStep } from "./niceTicks";
import { INDEX_FORMAT, PERCENT_FORMAT, USD_FORMAT } from "./adapters";

describe("axis labels follow the tick step", () => {
  it("never repeats a label on a zoomed index span", () => {
    const ticks = niceTicks(103.2, 104.8);
    const step = tickStep(ticks);
    const labels = ticks.map((v) => INDEX_FORMAT.axisAt!(v, step));
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.join(" ")).toMatch(/\.\d/);
  });

  it("keeps a wide index span whole", () => {
    expect(INDEX_FORMAT.axisAt!(105, 5)).toBe("105");
  });

  it("prints dollars in full when the step is under a thousand", () => {
    const ticks = niceTicks(85_100, 85_700);
    const step = tickStep(ticks);
    const labels = ticks.map((v) => USD_FORMAT.axisAt!(v, step));
    expect(new Set(labels).size).toBe(labels.length);
    expect(USD_FORMAT.axisAt!(85_000, 20_000)).toBe("$85k");
    expect(USD_FORMAT.axisAt!(1_500_000, 500_000)).toBe("$1.5M");
  });

  it("adds decimals to percent labels on a narrow span", () => {
    const ticks = niceTicks(-0.4, 0.9);
    const step = tickStep(ticks);
    const labels = ticks.map((v) => PERCENT_FORMAT.axisAt!(v, step));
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
