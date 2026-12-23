import { describe, expect, it } from "vitest";
import {
  STAGES,
  describeRestarts,
  formatAge,
  formatEvery,
  formatShare,
  freshnessStatus,
  parseInterval,
  toCoverageTotals,
  formatUtcStamp,
  toDataAsOf,
  toFreshness,
  toFunnel,
  toIngestAlerts,
  toMakeCoverage,
  toMetrics,
  toYearCoverage,
} from "./dataQuality";

const H = 3_600_000;
const D = 24 * H;

describe("toFunnel", () => {
  const rows = [
    { stage: "index", n: 600, priced_flag_disagrees: 0, reason_disagrees: 0 },
    { stage: "reserve_not_met", n: 200, priced_flag_disagrees: 0, reason_disagrees: 0 },
    { stage: "priced_other", n: 100, priced_flag_disagrees: 0, reason_disagrees: 0 },
    { stage: "modified", n: 80, priced_flag_disagrees: 1, reason_disagrees: 2 },
    { stage: "non_usd", n: 20, priced_flag_disagrees: 0, reason_disagrees: 0 },
  ];

  it("lists every stage in classification order, zero-filled", () => {
    const f = toFunnel(rows);
    expect(f.stages.map((s) => s.stage)).toEqual(STAGES.map((s) => s.stage));
    expect(f.stages.find((s) => s.stage === "race")?.n).toBe(0);
  });

  it("derives totals and shares from the stage counts", () => {
    const f = toFunnel(rows);
    expect(f).toMatchObject({ results: 1000, sold: 800, priced: 700, indexed: 600, unknown: 0 });
    expect(f.stages.find((s) => s.stage === "index")?.share).toBeCloseTo(0.6);
    expect(f.stages.reduce((s, r) => s + r.n, 0)).toBe(f.results);
  });

  it("sums the self-checks and counts stages it does not know", () => {
    const f = toFunnel([...rows, { stage: "mystery", n: 5, priced_flag_disagrees: 0, reason_disagrees: 0 }]);
    expect(f.pricedFlagDisagrees).toBe(1);
    expect(f.reasonDisagrees).toBe(2);
    expect(f.unknown).toBe(5);
  });

  it("reads bigint columns PostgREST returns as strings", () => {
    const f = toFunnel([{ stage: "index", n: "12", priced_flag_disagrees: 0, reason_disagrees: 0 }]);
    expect(f.indexed).toBe(12);
  });

  it("handles no rows without dividing by zero", () => {
    const f = toFunnel([]);
    expect(f.results).toBe(0);
    expect(f.stages.every((s) => s.share === 0)).toBe(true);
  });
});

describe("toYearCoverage", () => {
  it("sorts by year and treats missing filters as zero", () => {
    const years = toYearCoverage([
      { sale_year: 2026, results: 10, sold: 8, priced: 6, indexed: 5 },
      { sale_year: 2014, results: 3, sold: null, priced: null, indexed: null },
    ]);
    expect(years.map((y) => y.year)).toEqual([2014, 2026]);
    expect(years[0]).toMatchObject({ sold: 0, priced: 0, pricedShare: 0 });
    expect(years[1].pricedShare).toBeCloseTo(0.75);
  });
});

describe("toCoverageTotals", () => {
  it("sums every year and starts at the first year with results", () => {
    const totals = toCoverageTotals(
      toYearCoverage([
        { sale_year: 2013, results: 0, sold: 0, priced: 0, indexed: 0 },
        { sale_year: 2015, results: 7, sold: 5, priced: 4, indexed: 3 },
        { sale_year: 2014, results: 3, sold: 2, priced: 1, indexed: 1 },
      ]),
    );
    expect(totals).toEqual({ results: 10, priced: 5, firstYear: 2014 });
  });

  it("has no first year when nothing was ingested", () => {
    expect(toCoverageTotals([])).toEqual({ results: 0, priced: 0, firstYear: null });
  });
});

describe("toMakeCoverage", () => {
  const rows = [
    { make: "BMW", results: 50, sold: 40, priced: 30, rule_matched: 3, first_year: 2015, last_year: 2026 },
    { make: "Porsche", results: 90, sold: 80, priced: 70, rule_matched: 7, first_year: 2014, last_year: 2026 },
    { make: "Vespa", results: 5, sold: 5, priced: null, rule_matched: null, first_year: 2020, last_year: 2021 },
  ];

  it("ranks by priced sales and keeps totals across every make", () => {
    const m = toMakeCoverage(rows, 2);
    expect(m.top.map((r) => r.make)).toEqual(["Porsche", "BMW"]);
    expect(m).toMatchObject({ makes: 3, pricedMakes: 2, priced: 100, ruleMatched: 10 });
    expect(m.ruleMatchedShare).toBeCloseTo(0.1);
    expect(m.top[0].pricedShare).toBeCloseTo(70 / 80);
  });
});

describe("toMetrics", () => {
  it("maps keys and converts the refresh epoch", () => {
    const m = toMetrics([
      { key: "outlier:links_dropped", value: "69" },
      { key: "index:max_weight_share", value: 0.0415 },
      { key: "refreshed_at", value: 1_800_000_000 },
    ]);
    expect(m.linksDropped).toBe(69);
    expect(m.maxWeightShare).toBeCloseTo(0.0415);
    expect(m.refreshedAt?.getTime()).toBe(1_800_000_000_000);
    expect(m.rules).toBe(0);
  });

  it("has no refresh time when the key is missing", () => {
    expect(toMetrics([]).refreshedAt).toBeNull();
  });
});

describe("parseInterval", () => {
  it.each([
    ["1 day", D],
    ["2 days", 2 * D],
    ["01:00:00", H],
    ["1 day 02:30:00", D + 2.5 * H],
    ["3 mons", 90 * D],
    ["nonsense", 0],
  ])("%s", (text, ms) => expect(parseInterval(text)).toBe(ms));
});

describe("freshness", () => {
  it("is late only after 1.5 intervals", () => {
    expect(freshnessStatus(1.4 * H, H)).toBe("On time");
    expect(freshnessStatus(1.6 * H, H)).toBe("Late");
    expect(freshnessStatus(null, H)).toBe("No data");
  });

  it("does not call an unreadable time on time", () => {
    const [row] = toFreshness([{ source: "index", last_at: "soon", expected_every: "01:00:00" }]);
    expect(row).toMatchObject({ lastAt: null, ageMs: null, status: "No data" });
  });

  it("labels, ages and orders sources", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const rows = toFreshness(
      [
        { source: "index", last_at: "2026-12-10T11:13:00Z", expected_every: "01:00:00" },
        { source: "live_sync", last_at: "2026-12-10T08:17:00Z", expected_every: "01:00:00" },
        { source: "results_ingest", last_at: null, expected_every: "1 day" },
        { source: "something_new", last_at: "2026-12-10T11:00:00Z", expected_every: "1 day" },
      ],
      now,
    );
    expect(rows.map((r) => r.source)).toEqual(["results_ingest", "live_sync", "index", "something_new"]);
    expect(rows.map((r) => r.status)).toEqual(["No data", "Late", "On time", "On time"]);
    expect(rows[1].label).toBe("Live auctions");
    expect(rows[3].label).toBe("something_new");
    expect(rows[2].ageMs).toBe(47 * 60_000);
  });
});

describe("formatting", () => {
  it("formats shares, keeping tiny non-zero shares visible", () => {
    expect(formatShare(0.7012)).toBe("70.1%");
    expect(formatShare(0)).toBe("0.0%");
    expect(formatShare(0.00002)).toBe("<0.1%");
  });

  it("formats ages and intervals", () => {
    expect(formatAge(null)).toBe("never");
    expect(formatAge(30_000)).toBe("just now");
    expect(formatAge(47 * 60_000)).toBe("47 min ago");
    expect(formatAge(5 * H)).toBe("5 h ago");
    expect(formatAge(3 * D)).toBe("3 d ago");
    expect(formatEvery(H)).toBe("Hourly");
    expect(formatEvery(D)).toBe("Daily");
    expect(formatEvery(2 * D)).toBe("Every 2 days");
    expect(formatEvery(0)).toBe("—");
  });
});

describe("toDataAsOf", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const rows = (latest: string | null, ingest: string | null, prices: string | null = null) =>
    toFreshness(
      [
        { source: "latest_result", last_at: latest, expected_every: "2 days" },
        { source: "results_ingest", last_at: ingest, expected_every: "1 day" },
        { source: "model_prices", last_at: prices, expected_every: "1 hour" },
      ],
      now,
    );

  it("reads the newest sale as a UTC calendar date", () => {
    const asOf = toDataAsOf(rows("2026-12-09T00:00:00+00:00", "2026-12-10T06:44:00Z"));
    expect(asOf).toEqual({ date: "Dec 9, 2026", delayed: false, ingestAt: new Date("2026-12-10T06:44:00Z"), pricesAt: null });
  });

  it("carries the last price recalculation as the as-of time", () => {
    const asOf = toDataAsOf(rows("2026-12-09T00:00:00+00:00", "2026-12-10T06:44:00Z", "2026-12-10T11:05:00Z"));
    expect(asOf?.pricesAt).toEqual(new Date("2026-12-10T11:05:00Z"));
  });

  it("marks the line delayed when the newest sale or the ingest is late", () => {
    expect(toDataAsOf(rows("2026-12-05T00:00:00+00:00", "2026-12-10T06:44:00Z"))?.delayed).toBe(true);
    expect(toDataAsOf(rows("2026-12-09T00:00:00+00:00", "2026-12-08T06:00:00Z"))?.delayed).toBe(true);
  });

  it("does not call the data current when the ingest has no timing", () => {
    const latest = rows("2026-12-09T00:00:00+00:00", null).filter((s) => s.source === "latest_result");
    expect(toDataAsOf(latest)?.delayed).toBe(true);
  });

  it("shows nothing until the newest sale is known", () => {
    expect(toDataAsOf(rows(null, "2026-12-10T06:44:00Z"))).toBeNull();
    expect(toDataAsOf([])).toBeNull();
  });
});

describe("formatUtcStamp", () => {
  it("prints the date and a 24-hour UTC time, whatever the reader's zone", () => {
    expect(formatUtcStamp(new Date("2026-12-11T04:07:00Z"))).toBe("Dec 11, 2026 04:07 UTC");
    expect(formatUtcStamp(new Date("2026-12-31T23:59:59Z"))).toBe("Dec 31, 2026 23:59 UTC");
  });
});

describe("toIngestAlerts", () => {
  const row = (id: number, job: string, opened: string, resolved: string | null) => ({
    id,
    job,
    opened_at: opened,
    resolved_at: resolved,
    last_output_at: null,
    dispatches: 0,
    last_dispatch_status: null,
  });

  it("lists open alerts first, then the most recent, under the freshness labels", () => {
    const alerts = toIngestAlerts([
      row(3, "daily", "2026-12-10T12:00:00Z", "2026-12-10T13:00:00Z"),
      row(1, "live", "2026-12-09T08:00:00Z", null),
      row(2, "live", "2026-12-08T08:00:00Z", "2026-12-08T09:00:00Z"),
    ]);
    expect(alerts.map((a) => a.id)).toEqual([1, 3, 2]);
    expect(alerts.map((a) => a.label)).toEqual(["Live auctions", "Results ingest", "Live auctions"]);
    expect(alerts[0].resolvedAt).toBeNull();
  });
});

describe("describeRestarts", () => {
  it("says whether the watchdog restarted the job and whether the restart was accepted", () => {
    expect(describeRestarts({ dispatches: 0, lastDispatchStatus: null })).toBe("Not restarted");
    expect(describeRestarts({ dispatches: 1, lastDispatchStatus: null })).toBe("Restarted once");
    expect(describeRestarts({ dispatches: 3, lastDispatchStatus: 204 })).toBe("Restarted 3 times");
    expect(describeRestarts({ dispatches: 1, lastDispatchStatus: 202 })).toBe("Restarted once");
    expect(describeRestarts({ dispatches: 1, lastDispatchStatus: 403 })).toBe("Restart refused (HTTP 403)");
    expect(describeRestarts({ dispatches: 2, lastDispatchStatus: 422 })).toBe("Restart refused (HTTP 422)");
  });
});
