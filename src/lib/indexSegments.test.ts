import { describe, expect, it } from "vitest";
import { changeOver } from "@/lib/marketMetrics";
import { SEGMENTS, toSegmentIndexes, type SegmentIndexRow } from "@/lib/indexSegments";

const row = (segment: string, month: string, level: string | number | null, over: Partial<SegmentIndexRow> = {}): SegmentIndexRow => ({
  segment,
  month_start: month,
  level,
  constituents: 20,
  window_sales: 200,
  published: true,
  provisional: false,
  ...over,
});

describe("toSegmentIndexes", () => {
  it("groups rows into one series per segment and sorts each by month", () => {
    const out = toSegmentIndexes([
      row("German", "2020-03-01", "102.00"),
      row("German", "2020-01-01", "100.00"),
      row("German", "2020-02-01", "101.00"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].levels).toEqual([100, 101, 102]);
    expect(out[0].latest.month).toBe("2020-03-01");
    expect(out[0].name).toBe("German Index");
  });

  it("returns segments in SEGMENTS order, not the order the rows arrive in", () => {
    const out = toSegmentIndexes([
      row("American", "2020-01-01", "100.00"),
      row("American", "2020-02-01", "101.00"),
      row("Blue Chip", "2020-01-01", "100.00"),
      row("Blue Chip", "2020-02-01", "105.00"),
    ]);
    expect(out.map((s) => s.key)).toEqual(["Blue Chip", "American"]);
  });

  it("drops a segment with fewer than two months: there is no change to show", () => {
    expect(toSegmentIndexes([row("Italian", "2020-01-01", "100.00")])).toEqual([]);
  });

  it("ignores segments the view reports but SEGMENTS does not list", () => {
    const out = toSegmentIndexes([
      row("Swedish", "2020-01-01", "100.00"),
      row("Swedish", "2020-02-01", "101.00"),
    ]);
    expect(out).toEqual([]);
  });

  it("carries the previous level over a month whose level is not a number, and marks it unpublished", () => {
    const out = toSegmentIndexes([
      row("Core", "2020-01-01", "100.00"),
      row("Core", "2020-02-01", "not a number"),
      row("Core", "2020-03-01", "103.00"),
    ]);
    expect(out[0].levels).toEqual([100, 100, 103]);
    expect(out[0].points[1]).toMatchObject({ month: "2020-02-01", published: false });
    expect(out[0].unpublishedMonths).toBe(1);
  });

  it("never reads a null level as 0: the month carries forward and changes span real levels", () => {
    const out = toSegmentIndexes([
      row("German", "2020-03-01", "110.00"),
      row("German", "2020-01-01", "100.00"),
      row("German", "2020-02-01", null),
    ]);
    expect(out[0].levels).toEqual([100, 100, 110]);
    expect(Math.min(...out[0].levels)).toBeGreaterThan(0);
    expect(changeOver(out[0].levels, 1)).toBeCloseTo(10);
    expect(changeOver(out[0].levels, 2)).toBeCloseTo(10);
  });

  it("drops leading null months, which have nothing to carry", () => {
    const out = toSegmentIndexes([
      row("Japanese", "2020-01-01", null),
      row("Japanese", "2020-02-01", ""),
      row("Japanese", "2020-03-01", "100.00"),
      row("Japanese", "2020-04-01", "101.00"),
    ]);
    expect(out[0].points.map((p) => p.month)).toEqual(["2020-03-01", "2020-04-01"]);
  });

  it("drops a segment left with fewer than two months once nulls are set aside", () => {
    expect(toSegmentIndexes([row("Core", "2020-01-01", null), row("Core", "2020-02-01", "100.00")])).toEqual([]);
  });

  it("counts the months that carried forward", () => {
    const out = toSegmentIndexes([
      row("Italian", "2020-01-01", "100.00"),
      row("Italian", "2020-02-01", "100.00", { published: false, constituents: 3 }),
      row("Italian", "2020-03-01", "104.00"),
    ]);
    expect(out[0].unpublishedMonths).toBe(1);
  });
});

describe("SEGMENTS", () => {
  it("has one market segment, which the panel excludes, and unique keys", () => {
    expect(SEGMENTS.filter((s) => s.kind === "market")).toHaveLength(1);
    expect(new Set(SEGMENTS.map((s) => s.key)).size).toBe(SEGMENTS.length);
  });

});
