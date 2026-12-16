import { describe, expect, it } from "vitest";
import { defined } from "@/test/defined";
import { INDEX_PARAMS } from "@/lib/collectorIndex";
import { SEGMENTS } from "@/lib/indexSegments";
import { LATE_AFTER, STAGES } from "@/lib/dataQuality";
import {
  FRESHNESS_HOURS,
  FUNNEL_STAGES,
  INDEX_BASE_LEVEL,
  INDEX_BASE_MONTH,
  MEDIAN_POINTS,
  SEGMENT_KEYS,
  freshnessChecks,
  funnelChecks,
  indexChecks,
  modelPriceChecks,
  monthGaps,
  segmentChecks,
  summarize,
  toMarkdown,
  type CheckResult,
  type FunnelRow,
  type IndexRow,
  type ModelPriceRow,
  type SegmentRow,
} from "./contracts";

const NOW = new Date("2026-12-11T08:00:00Z");

/** Monthly rows from 2020-01 through 2026-12, the last provisional. */
function series(level: (i: number) => number | string | null = (i) => (i === 0 ? 100 : 100 + i / 10)): IndexRow[] {
  const rows: IndexRow[] = [];
  for (let i = 0; i < 84; i++) {
    const y = 2020 + Math.floor(i / 12);
    const m = (i % 12) + 1;
    rows.push({ month_start: `${y}-${String(m).padStart(2, "0")}-01`, level: level(i), published: true, provisional: i === 83 });
  }
  return rows;
}

function failed(results: CheckResult[]): string[] {
  return results.filter((r) => !r.ok).map((r) => `${r.severity}: ${r.check}`);
}

function model(over: Partial<ModelPriceRow> = {}): ModelPriceRow {
  return {
    slug: "porsche/996-911",
    parent_slug: null,
    make: "Porsche",
    model: "911",
    year_min: 1999,
    year_max: 2005,
    sales_total: 1290,
    sales_12m: 200,
    last_sale_date: "2026-12-09",
    first_month: "2022-01-01",
    monthly_median: Array.from({ length: MEDIAN_POINTS }, () => 30000),
    monthly_count: Array.from({ length: MEDIAN_POINTS }, () => 20),
    ...over,
  };
}

describe("parameters mirror the app", () => {
  it("uses the index base the app and migration use", () => {
    expect(INDEX_BASE_MONTH).toBe(INDEX_PARAMS.baseMonth);
    expect(INDEX_BASE_LEVEL).toBe(INDEX_PARAMS.baseLevel);
  });

  it("accepts exactly the segments the app knows", () => {
    expect([...SEGMENT_KEYS].sort()).toEqual(SEGMENTS.map((s) => s.key).sort());
  });
});

describe("monthGaps", () => {
  it("lists missing months, across a year boundary", () => {
    expect(monthGaps(["2020-11-01", "2021-02-01", "2020-12-01"])).toEqual(["2021-01-01"]);
    expect(monthGaps(["2020-01-01"])).toEqual([]);
  });
});

describe("indexChecks", () => {
  it("passes a complete series", () => {
    expect(failed(indexChecks(series(), NOW))).toEqual([]);
  });

  it("fails a base month that is not 100", () => {
    expect(failed(indexChecks(series((i) => (i === 0 ? 99.5 : 101)), NOW))).toEqual(["error: base month 2020-01-01 = 100"]);
  });

  it("fails a missing month and a null or zero level", () => {
    const rows = series();
    rows.splice(10, 1);
    rows[20].level = null;
    rows[30].level = 0;
    expect(failed(indexChecks(rows, NOW))).toEqual([
      "error: not_null(month_start, level, published, provisional)",
      "error: no month gaps",
      "error: accepted_range(level > 0)",
    ]);
  });

  it("fails a duplicated month", () => {
    const rows = series();
    rows.push({ ...rows[5] });
    expect(failed(indexChecks(rows, NOW))).toContain("error: unique(month_start)");
  });

  it("warns on an outsized monthly move", () => {
    expect(failed(indexChecks(series((i) => (i === 0 ? 100 : i === 40 ? 150 : 101)), NOW))).toEqual([
      "warn: monthly move within ±20%",
    ]);
  });

  it("fails a provisional month that is not the latest", () => {
    const rows = series();
    rows[50].provisional = true;
    expect(failed(indexChecks(rows, NOW))).toEqual(["error: only the latest month provisional"]);
  });

  it("warns one month behind and fails two", () => {
    expect(failed(indexChecks(series(), new Date("2027-01-01T00:30:00Z")))).toEqual(["warn: freshness(latest month)"]);
    expect(failed(indexChecks(series(), new Date("2027-02-03T00:00:00Z")))).toEqual(["error: freshness(latest month)"]);
  });

  it("reads numeric strings, which PostgREST returns for numeric columns", () => {
    expect(failed(indexChecks(series((i) => (i === 0 ? "100.00" : "101.5")), NOW))).toEqual([]);
  });
});

describe("segmentChecks", () => {
  const headline = series();
  const all = (): SegmentRow[] => SEGMENT_KEYS.flatMap((segment) => series().map((r) => ({ ...r, segment })));

  it("passes complete segments that match the headline", () => {
    expect(failed(segmentChecks(all(), headline, NOW))).toEqual([]);
  });

  it("reports a failing segment once, by name", () => {
    const rows = all().filter((r) => !(r.segment === "Japanese" && r.month_start === "2023-05-01"));
    const results = segmentChecks(rows, headline, NOW);
    expect(failed(results)).toEqual(["error: no month gaps, per segment"]);
    expect(results.find((r) => !r.ok)?.detail).toContain("Japanese");
  });

  it("fails an unknown or missing segment", () => {
    const rows = all().map((r) => (r.segment === "Core" ? { ...r, segment: "Mid" } : r));
    expect(failed(segmentChecks(rows, headline, NOW))).toEqual([
      "error: accepted_values(segment)",
      "error: every segment present",
    ]);
  });

  it("fails when the headline view differs from the Market segment", () => {
    const changed = series();
    changed[40].level = 90;
    expect(failed(segmentChecks(all(), changed, NOW))).toEqual(["error: collector_car_index = Market segment"]);
  });
});

describe("modelPriceChecks", () => {
  it("passes clean rows", () => {
    expect(failed(modelPriceChecks([model()], NOW))).toEqual([]);
  });

  it("fails a negative or zero median but allows gaps", () => {
    const medians = defined(model().monthly_median).slice();
    medians[3] = null;
    expect(failed(modelPriceChecks([model({ monthly_median: medians })], NOW))).toEqual([]);
    medians[7] = -5;
    expect(failed(modelPriceChecks([model({ monthly_median: medians })], NOW))).toEqual(["error: accepted_range(monthly_median > 0)"]);
    medians[7] = 0;
    expect(failed(modelPriceChecks([model({ monthly_median: medians })], NOW))).toEqual(["error: accepted_range(monthly_median > 0)"]);
  });

  it("allows no medians only when the last sale predates the window", () => {
    const empty = Array.from({ length: MEDIAN_POINTS }, () => null);
    expect(failed(modelPriceChecks([model({ monthly_median: empty, last_sale_date: "2016-04-14" })], NOW))).toEqual([]);
    expect(failed(modelPriceChecks([model({ monthly_median: empty })], NOW))).toEqual(["error: sold in window -> has a median"]);
  });

  it("fails nulls, duplicate slugs, short arrays, bad counts, years and dates", () => {
    const results = modelPriceChecks(
      [
        model({ make: null }),
        model(),
        model({ slug: "a", monthly_count: [1] }),
        model({ slug: "b", sales_12m: 5, sales_total: 4 }),
        model({ slug: "c", year_min: 1970, year_max: 1960 }),
        model({ slug: "d", last_sale_date: "2026-12-12" }),
      ],
      NOW,
    );
    expect(failed(results)).toEqual([
      "error: not_null(slug, make, model, sales_total, sales_12m, last_sale_date, first_month, monthly_median, monthly_count)",
      "error: unique(slug)",
      "error: 60 monthly points",
      "error: 0 <= sales_12m <= sales_total, sales_total >= 1",
      "error: accepted_range(1885 <= year_min <= year_max <= 2027)",
      "error: last_sale_date not in the future",
    ]);
  });

  it("warns, not fails, on an orphaned parent slug", () => {
    expect(failed(modelPriceChecks([model({ slug: "vw/iltis", parent_slug: "vw/military" })], NOW))).toEqual([
      "warn: relationships(parent_slug -> slug)",
    ]);
  });
});

describe("funnelChecks", () => {
  const funnel = (over: Partial<Record<string, Partial<FunnelRow>>> = {}): FunnelRow[] =>
    [
      ["reserve_not_met", 54684],
      ["index", 168731],
      ["priced_other", 10459],
      ["modified", 16203],
      ["non_usd", 231],
    ].map(([stage, n]) => ({ stage: String(stage), n, priced_flag_disagrees: 0, reason_disagrees: 0, ...over[String(stage)] }));

  it("mirrors the stages the /data page knows", () => {
    expect([...FUNNEL_STAGES]).toEqual(STAGES.map((s) => s.stage));
  });

  it("passes the measured funnel and reports sell-through", () => {
    const results = funnelChecks(funnel());
    expect(failed(results)).toEqual([]);
    expect(results.find((r) => r.check.startsWith("sell-through"))?.detail).toBe("78.2% (195624 of 250308)");
  });

  it("fails when the priced flag or the exclusion reason disagrees", () => {
    const results = funnelChecks(funnel({ index: { priced_flag_disagrees: 3 }, modified: { reason_disagrees: "2" } }));
    expect(failed(results)).toEqual([
      "error: is_priced agrees with the stage",
      "error: exclusion reason agrees with is_comparable_sale",
    ]);
  });

  it("fails on an unknown stage and an empty view, warns on implausible sell-through", () => {
    expect(failed(funnelChecks([{ stage: "mystery", n: 1, priced_flag_disagrees: 0, reason_disagrees: 0 }]))).toEqual([
      "error: accepted_values(stage)",
      "warn: sell-through between 60% and 90%",
    ]);
    expect(failed(funnelChecks([]))).toContain("error: results > 0");
    expect(failed(funnelChecks(funnel({ reserve_not_met: { n: 1 } })))).toEqual(["warn: sell-through between 60% and 90%"]);
  });
});

describe("freshnessChecks", () => {
  const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
  const fresh = () => Object.keys(FRESHNESS_HOURS).map((source) => ({ source, last_at: hoursAgo(0.5) }));

  it("passes fresh sources", () => {
    expect(failed(freshnessChecks(fresh(), NOW))).toEqual([]);
  });

  it("fails a latest sale older than the footer's late rule", () => {
    expect(FRESHNESS_HOURS.latest_result.error).toBe(48 * LATE_AFTER);
    const rows = fresh().map((r) => (r.source === "latest_result" ? { ...r, last_at: hoursAgo(73) } : r));
    expect(failed(freshnessChecks(rows, NOW))).toEqual(["error: freshness(latest_result) < 72 h"]);
  });

  it("passes yesterday's sale date in the hours before the morning ingest", () => {
    const before = new Date("2026-12-16T06:30:00Z");
    const rows = fresh().map((r) => (r.source === "latest_result" ? { ...r, last_at: "2026-12-14T00:00:00+00:00" } : { ...r, last_at: before.toISOString() }));
    expect(failed(freshnessChecks(rows, before))).toEqual([]);
  });

  it("fails from the midnight after one missed morning ingest", () => {
    const later = new Date("2026-12-17T00:30:00Z");
    const rows = fresh().map((r) => (r.source === "latest_result" ? { ...r, last_at: "2026-12-14T00:00:00+00:00" } : { ...r, last_at: later.toISOString() }));
    expect(failed(freshnessChecks(rows, later))).toEqual(["error: freshness(latest_result) < 72 h"]);
  });

  it("warns, then fails, as the live sync falls behind", () => {
    const at = (h: number) => fresh().map((r) => (r.source === "live_sync" ? { ...r, last_at: hoursAgo(h) } : r));
    expect(failed(freshnessChecks(at(5), NOW))).toEqual(["warn: freshness(live_sync) < 3 h"]);
    expect(failed(freshnessChecks(at(25), NOW))).toEqual(["error: freshness(live_sync) < 24 h"]);
  });

  it("fails a missing source and warns on an unknown one", () => {
    const rows = [...fresh().filter((r) => r.source !== "index"), { source: "research", last_at: hoursAgo(1) }];
    expect(failed(freshnessChecks(rows, NOW))).toEqual(["error: freshness(index)", "warn: every source has a contract"]);
  });
});

describe("report", () => {
  it("puts failures first and escapes table cells", () => {
    const results: CheckResult[] = [
      { dataset: "a", check: "ok", severity: "error", ok: true, detail: "fine" },
      { dataset: "b", check: "x | y", severity: "error", ok: false, detail: "bad" },
      { dataset: "c", check: "w", severity: "warn", ok: false, detail: "meh" },
    ];
    expect(summarize(results).errors).toHaveLength(1);
    const md = toMarkdown(results, NOW);
    expect(md).toContain("1 failed, 1 warning, 1 passed");
    const lines = md.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Status") && !l.startsWith("| ---"));
    expect(lines.map((l) => l.split(" | ")[0])).toEqual(["| **FAIL**", "| warn", "| pass"]);
    expect(md).toContain("x \\| y");
  });
});
