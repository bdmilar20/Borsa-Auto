import { describe, expect, it } from "vitest";
import { toCollectorIndex, type CollectorIndexRow } from "@/lib/collectorIndex";
import { changeOver } from "@/lib/marketMetrics";
import { defined } from "@/test/defined";

const row = (month_start: string, level: number | string | null, extra: Partial<CollectorIndexRow> = {}) => ({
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
  it("never plots a null level as 0: the previous level carries forward, unpublished", () => {
    const index = toCollectorIndex([
      row("2020-01-01", "100.00"),
      row("2020-02-01", null, { published: true }),
      row("2020-03-01", "120.00"),
    ]);
    expect(index?.levels).toEqual([100, 100, 120]);
    expect(index?.points[1]).toMatchObject({ month: "2020-02-01", level: 100, published: false });
    // One point per month, so a two-month window spans January to March, +20%.
    expect(changeOver(index?.levels ?? [], 2)).toBeCloseTo(20);
  });

  it("treats blank and non-numeric levels like null", () => {
    const index = toCollectorIndex([row("2020-01-01", 100), row("2020-02-01", ""), row("2020-03-01", "n/a"), row("2020-04-01", 105)]);
    expect(index?.levels).toEqual([100, 100, 100, 105]);
  });

  it("starts at the first month with a level, and is null when no month has one", () => {
    expect(toCollectorIndex([row("2020-01-01", null), row("2020-02-01", "100.00")])?.points.map((p) => p.month)).toEqual([
      "2020-02-01",
    ]);
    expect(toCollectorIndex([row("2020-01-01", null), row("2020-02-01", null)])).toBeNull();
  });

  it("keeps a null latest month as the last real level, so the headline never reads 0", () => {
    const index = toCollectorIndex([row("2020-01-01", "100.00"), row("2020-02-01", "101.50"), row("2020-03-01", null, { provisional: true })]);
    expect(index?.latest).toMatchObject({ month: "2020-03-01", level: 101.5, provisional: true, published: false });
  });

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
    expect(changeOver(defined(idx).levels, 1)).toBeCloseTo(20);
  });
});
