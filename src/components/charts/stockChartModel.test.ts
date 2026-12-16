import { isoToMs } from "@/lib/timeAxis";
import { USD_FORMAT } from "./adapters";
import { buildView, describeView, nearestIndex, readoutFor, volumeBarsFor, type ReadoutState } from "./stockChartModel";
import { defined } from "@/test/defined";

const months = ["2024-01-01", "2024-02-01", "2024-03-01", "2024-04-01"].map(isoToMs);
const series = [{ id: "v", name: "Price", points: [] }];
const prepared = [months.map((ms, i) => ({ ms, v: [100, 120, 90, 110][i] }))];

const view = (over: Partial<Parameters<typeof buildView>[0]> = {}) =>
  buildView({
    allTimes: months,
    months: 12,
    prepared,
    inputs: series,
    percent: false,
    isMulti: false,
    markerRows: [],
    compact: false,
    hasVolume: false,
    ...over,
  });

const idle: ReadoutState = {
  range: "1Y",
  hover: null,
  anchor: null,
  measuring: false,
  isMulti: false,
  markerHover: null,
  volumeAt: () => null,
};

describe("nearestIndex", () => {
  it("finds the closest time and breaks ties toward the earlier one", () => {
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestIndex([0, 10, 20], 16)).toBe(2);
    expect(nearestIndex([0, 10, 20], 15)).toBe(1);
    expect(nearestIndex([0, 10, 20], -5)).toBe(0);
    expect(nearestIndex([0, 10, 20], 99)).toBe(2);
  });
});

describe("buildView", () => {
  it("is null with fewer than two months", () => {
    expect(view({ allTimes: [] })).toBeNull();
    expect(view({ allTimes: months.slice(0, 1), prepared: [prepared[0].slice(0, 1)] })).toBeNull();
  });

  it("keys chart rows by series id and marks the direction of the window", () => {
    const v = defined(view());
    expect(v.data.map((r) => r.v)).toEqual([100, 120, 90, 110]);
    expect(v.up).toBe(true);
    expect(v.yDomain[0]).toBeLessThanOrEqual(90);
    expect(v.yDomain[1]).toBeGreaterThanOrEqual(120);
  });

  it("with volume bars and no sale dots, drops the floor for the bars but adds no headroom", () => {
    const v = defined(view({ hasVolume: true }));
    // Line 90-120 (span 30); bars take 0.18 x 1.5 of the span below it.
    expect(v.yDomain[0]).toBeLessThanOrEqual(90 - 30 * 0.18 * 1.5);
    expect(v.yDomain[0]).toBeGreaterThanOrEqual(70);
    expect(v.yDomain[1]).toBeLessThanOrEqual(130);
  });

  it("plots percent change from the window's start", () => {
    const v = defined(view({ percent: true, isMulti: true }));
    expect(v.rows[0].plotted[0]).toBe(0);
    expect(v.rows[0].plotted[1]).toBeCloseTo(20);
  });

  it("keeps sales near the line and drops outliers", () => {
    const markerRows = [
      { t: "2024-02-10", v: 115, ms: isoToMs("2024-02-10") },
      { t: "2024-02-12", v: 10_000, ms: isoToMs("2024-02-12") },
    ];
    expect(defined(view({ markerRows })).dots.map((d) => d.v)).toEqual([115]);
  });
});

describe("readoutFor", () => {
  it("reads the whole window when idle", () => {
    const r = readoutFor(view(), idle);
    expect(r.value).toBe(110);
    expect(r.change).toBeCloseTo(10);
    expect(r.isHover).toBe(false);
  });

  it("reads change from the window's start at the hovered month", () => {
    const r = readoutFor(view(), { ...idle, hover: 1 });
    expect(r.value).toBe(120);
    expect(r.change).toBeCloseTo(20);
    expect(r.t).toBe(months[1]);
  });

  it("reads the change between the measured months, whichever way the drag went", () => {
    const r = readoutFor(view(), { ...idle, measuring: true, anchor: 2, hover: 1 });
    expect(r.value).toBe(90);
    expect(r.change).toBeCloseTo(-25);
    expect(r.isMeasuring).toBe(true);
  });

  it("shows no value or change for several series", () => {
    const r = readoutFor(view({ isMulti: true }), { ...idle, isMulti: true });
    expect(r.value).toBeNull();
    expect(r.change).toBeNull();
  });
});

describe("describeView", () => {
  it("states the span, change, high and low", () => {
    const text = describeView(view(), { isMulti: false, inputs: series, percent: false, format: USD_FORMAT });
    expect(text).toMatch(/^Monthly, Jan .24 to Apr .24\./);
    expect(text).toContain("high $120 in Feb");
    expect(text).toContain("low $90 in Mar");
  });
  it("withholds a change whose window ends rest on too few sales", () => {
    const thin = [months.map((ms, i) => ({ ms, v: [100, 120, 90, 110][i], n: [2, 9, 9, 9][i] }))];
    const text = describeView(view({ prepared: thin }), { isMulti: false, inputs: series, percent: false, format: USD_FORMAT });
    expect(text).toContain("$100 to $110 (not enough sales to quote a change)");
    expect(text).not.toContain("+10.0%");
    const deep = [months.map((ms, i) => ({ ms, v: [100, 120, 90, 110][i], n: 9 }))];
    expect(describeView(view({ prepared: deep }), { isMulti: false, inputs: series, percent: false, format: USD_FORMAT })).toContain("(+10.0%)");
  });

  it("names the thin series in a multi-series percent view", () => {
    const two = [
      { id: "a", name: "360", points: [] },
      { id: "b", name: "California", points: [] },
    ];
    const rows = [
      months.map((ms, i) => ({ ms, v: [100, 105, 108, 115][i], n: 9 })),
      months.map((ms, i) => ({ ms, v: [100, 80, 60, 43][i], n: [3, 9, 9, 9][i] })),
    ];
    const text = describeView(view({ prepared: rows, inputs: two, isMulti: true, percent: true }), {
      isMulti: true,
      inputs: two,
      percent: true,
      format: { axis: String, value: (v) => `${v.toFixed(1)}%` },
    });
    expect(text).toContain("360: 15.0%");
    expect(text).toContain("California: not enough sales to quote");
  });
});

describe("volumeBarsFor", () => {
  it("scales bars to the busiest month and skips empty ones", () => {
    const plot = { x: 0, y: 0, width: 300, height: 100 };
    const bars = volumeBarsFor(defined(view()), plot, new Map([[months[0], 2], [months[1], 4], [months[2], 0]]));
    expect(bars.map((b) => b.t)).toEqual([months[0], months[1]]);
    expect(bars[1].h).toBeCloseTo(18);
    expect(bars[0].h).toBeCloseTo(9);
  });
});
