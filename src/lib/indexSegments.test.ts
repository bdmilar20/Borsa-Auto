import { describe, expect, it } from "vitest";
import { SEGMENTS, segmentMeta, toSegmentIndexes, type SegmentIndexRow } from "@/lib/indexSegments";

const row = (segment: string, month: string, level: string, over: Partial<SegmentIndexRow> = {}): SegmentIndexRow => ({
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

  it("skips rows whose level is not a finite number", () => {
    const out = toSegmentIndexes([
      row("Core", "2020-01-01", "100.00"),
      row("Core", "2020-02-01", "not a number"),
      row("Core", "2020-03-01", "103.00"),
    ]);
    expect(out[0].levels).toEqual([100, 103]);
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

  it("looks a segment up by the key the view uses", () => {
    expect(segmentMeta("Blue Chip")?.name).toBe("Blue Chip Index");
    expect(segmentMeta("Nonesuch")).toBeUndefined();
  });
});
