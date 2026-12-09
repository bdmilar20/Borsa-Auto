import { describe, expect, it } from "vitest";
import { toCollectorIndex, type CollectorIndexRow } from "@/lib/collectorIndex";
import { changeOver } from "@/lib/marketMetrics";

const row = (month_start: string, level: number | string, extra: Partial<CollectorIndexRow> = {}) => ({
  month_start,
  level,
  constituents: 40,
  window_sales: 400,
  max_weight_share: "0.05",
  published: true,
  provisional: false,
  ...extra,
});

describe("toCollectorIndex", () => {
  it("returns null for an empty view", () => {
    expect(toCollectorIndex([])).toBeNull();
  });

  it("sorts by month and parses numeric levels sent as strings", () => {
    const idx = toCollectorIndex([
      row("2020-03-01", "110.00", { provisional: true }),
      row("2020-01-01", "100.00"),
      row("2020-02-01", 105),
    ]);
    expect(idx?.levels).toEqual([100, 105, 110]);
    expect(idx?.points.map((p) => p.label)).toEqual(["Jan 2020", "Feb 2020", "Mar 2020"]);
    expect(idx?.latest.provisional).toBe(true);
  });

  it("feeds changeOver directly", () => {
    const idx = toCollectorIndex([row("2020-01-01", 100), row("2020-02-01", 120)]);
    expect(changeOver(idx!.levels, 1)).toBeCloseTo(20);
  });
});
