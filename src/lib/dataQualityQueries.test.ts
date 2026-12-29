import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake, type Call, type Reply } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

import { fetchDataQuality, useCoverageTotals, useDataAsOf } from "@/lib/dataQualityQueries";

const NOW = new Date("2026-12-11T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

const TABLES: Record<string, Reply> = {
  data_quality_funnel: {
    data: [
      ["reserve_not_met", 200],
      ["non_usd", 20],
      ["not_vehicle", 5],
      ["modified", 75],
      ["priced_other", 100],
      ["index", 600],
    ].map(([stage, n]) => ({ stage, n, priced_flag_disagrees: 0, reason_disagrees: 0 })),
  },
  data_quality_by_year: {
    data: [
      { sale_year: 2026, results: "600", sold: 480, priced: 420, indexed: 360 },
      { sale_year: 2025, results: 400, sold: 320, priced: 280, indexed: 240 },
    ],
  },
  data_quality_by_make: { data: [{ make: "Porsche", results: 1000, sold: 800, priced: 700, rule_matched: 70, first_year: 2014, last_year: 2026 }] },
  data_quality_currencies: { data: [{ currency: "EUR", n: "15" }, { currency: null, n: 5 }] },
  data_quality_metrics: {
    data: [
      { key: "outlier:links_dropped", value: "3" },
      ...["outlier:links_thin", "outlier:links_eligible", "index:months", "index:unpublished_months", "index:max_weight_share",
        "mapping:rules", "mapping:models", "mapping:variant_models", "refreshed_at"].map((key) => ({ key, value: 1 })),
    ],
  },
  "rpc:data_freshness": {
    data: [
      { source: "results_ingest", last_at: hoursAgo(5), expected_every: "1 day" },
      { source: "latest_result", last_at: "2026-12-10T00:00:00+00:00", expected_every: "2 days" },
    ],
  },
  ingest_alerts: { data: [{ id: 1, job: "live", opened_at: hoursAgo(1), resolved_at: null, last_output_at: hoursAgo(3), dispatches: 1, last_dispatch_status: 204 }] },
};

const answer = (overrides: Record<string, Reply> = {}) => (call: Call) => overrides[call.table] ?? TABLES[call.table] ?? { data: [] };

beforeEach(() => {
  supabaseFake.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("fetchDataQuality", () => {
  it("assembles every section of the report from its own view", async () => {
    supabaseFake.respond(answer());
    const report = await fetchDataQuality();
    expect(report.funnel).toMatchObject({ results: 1000, sold: 800, priced: 700, indexed: 600, unknown: 0 });
    expect(report.years.map((y) => y.year)).toEqual([2025, 2026]);
    expect(report.years[1].results).toBe(600);
    expect(report.makes.top[0].make).toBe("Porsche");
    expect(report.metrics.linksDropped).toBe(3);
    expect(report.freshness.map((f) => f.source).sort()).toEqual(["latest_result", "results_ingest"]);
    expect(report.alerts).toHaveLength(1);
  });

  it("names an unknown currency and reads counts that arrive as strings", async () => {
    supabaseFake.respond(answer());
    expect((await fetchDataQuality()).currencies).toEqual([
      { currency: "EUR", n: 15 },
      { currency: "Unknown", n: 5 },
    ]);
  });

  it("still returns the report when only the alerts read fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    supabaseFake.respond(answer({ ingest_alerts: { error: { code: "42501" } } }));
    const report = await fetchDataQuality();
    expect(report.alerts).toBeNull();
    expect(logged).toHaveBeenCalledWith("[data-quality.alerts]", { code: "42501" });
    logged.mockRestore();
    expect(report.funnel.results).toBe(1000);
  });

  it("fails when a core view fails", async () => {
    const error = { code: "57014" };
    supabaseFake.respond(answer({ data_quality_funnel: { error } }));
    await expect(fetchDataQuality()).rejects.toBe(error);
  });

  it.each(["data_quality_funnel", "data_quality_by_year", "data_quality_by_make", "data_quality_metrics"])(
    "fails rather than reporting zeros when %s comes back empty",
    async (view) => {
      supabaseFake.respond(answer({ [view]: { data: [] } }));
      await expect(fetchDataQuality()).rejects.toThrow("came back empty");
    },
  );

  const metrics = TABLES.data_quality_metrics.data as { key: string; value: unknown }[];
  it.each([
    ["one metric alone", { data_quality_metrics: { data: metrics.slice(0, 1) } }],
    ["a metric without a value", { data_quality_metrics: { data: metrics.map((m, i) => (i === 3 ? { ...m, value: null } : m)) } }],
    ["a stage without a count", { data_quality_funnel: { data: [{ stage: "index", n: null, priced_flag_disagrees: 0, reason_disagrees: 0 }] } }],
    ["a stage without its self-check", { data_quality_funnel: { data: [{ stage: "index", n: 5 }] } }],
    ["a year without results", { data_quality_by_year: { data: [{ sale_year: 2026 }] } }],
    ["a make without results", { data_quality_by_make: { data: [{ make: "Porsche" }] } }],
  ] satisfies [string, Record<string, Reply>][])("fails rather than inventing zeros for %s", async (_name, part) => {
    supabaseFake.respond(answer(part));
    await expect(fetchDataQuality()).rejects.toThrow("came back incomplete");
  });

  it.each([null, {}, [{}], [{ job: "live", opened_at: "2026-12-11" }]])("does not read %j as no alerts", async (data) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    supabaseFake.respond(answer({ ingest_alerts: { data } }));
    expect((await fetchDataQuality()).alerts).toBeNull();
    logged.mockRestore();
    supabaseFake.respond(answer({ ingest_alerts: { data: [] } }));
    expect((await fetchDataQuality()).alerts).toEqual([]);
  });

  it("treats a null freshness or currency answer as empty", async () => {
    supabaseFake.respond(answer({ "rpc:data_freshness": { data: null }, data_quality_currencies: { data: null } }));
    const report = await fetchDataQuality();
    expect(report.freshness).toEqual([]);
    expect(report.currencies).toEqual([]);
  });
});

describe("useDataAsOf", () => {
  it("dates the data by the newest sale", async () => {
    supabaseFake.respond(answer());
    const { result, unmount } = renderHook(() => useDataAsOf());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.date).toBe("Dec 10, 2026");
    expect(result.current.data?.delayed).toBe(false);
    unmount();
  });

  it("has no date when the function reports no latest result", async () => {
    supabaseFake.respond(answer({ "rpc:data_freshness": { data: [] } }));
    const { result, unmount } = renderHook(() => useDataAsOf());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    unmount();
  });
});

describe("useCoverageTotals", () => {
  it.each([null, []])("fails on %j instead of reporting no results", async (data) => {
    supabaseFake.respond(answer({ data_quality_by_year: { data } }));
    const { result, unmount } = renderHook(() => useCoverageTotals());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    unmount();
  });

  it("sums results and priced sales across years and names the first year", async () => {
    supabaseFake.respond(answer());
    const { result, unmount } = renderHook(() => useCoverageTotals());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ results: 1000, priced: 700, firstYear: 2025 });
    unmount();
  });
});

it("requires all year fields for both the report and coverage totals", async () => {
  supabaseFake.respond(answer({ data_quality_by_year: { data: [{ sale_year: 2026, results: 10 }] } }));
  await expect(fetchDataQuality()).rejects.toThrow("incomplete");
  const view = renderHook(useCoverageTotals);
  await waitFor(() => expect(view.result.current.isError).toBe(true));
  view.unmount();
});

it("accepts SQL nulls but refuses omitted make columns", async () => {
  const make = { make: "BMW", results: 1, sold: null, priced: null, rule_matched: null, first_year: null, last_year: null };
  const year = { sale_year: 2026, results: 1, sold: null, priced: null, indexed: null };
  supabaseFake.respond(answer({ data_quality_by_year: { data: [year] }, data_quality_by_make: { data: [make] } }));
  expect((await fetchDataQuality()).years[0].results).toBe(1);
  supabaseFake.respond(answer({ data_quality_by_make: { data: [{ make: "BMW", results: 1 }] } }));
  await expect(fetchDataQuality()).rejects.toThrow("incomplete");
});

it.each(["resolved_at", "last_output_at", "opened_at"])("refuses a malformed alert %s", async (column) => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const alert = { id: 1, job: "live", opened_at: hoursAgo(1), resolved_at: null, last_output_at: null, dispatches: 0, last_dispatch_status: null };
  supabaseFake.respond(answer({ ingest_alerts: { data: [alert] } }));
  expect((await fetchDataQuality()).alerts).toHaveLength(1);
  supabaseFake.respond(answer({ ingest_alerts: { data: [{ ...alert, [column]: "bad" }] } }));
  expect((await fetchDataQuality()).alerts).toBeNull();
  logged.mockRestore();
});

it.each([
  ["data_quality_funnel", { n: 1, priced_flag_disagrees: 0, reason_disagrees: 0 }],
  ["data_quality_currencies", { currency: "EUR" }],
  ["rpc:data_freshness", { source: "index", expected_every: "1 day" }],
  ["rpc:data_freshness", { source: "index", last_at: "broken", expected_every: "1 day" }],
] as const)("requires complete rows from %s", async (table, row) => {
  supabaseFake.respond(answer({ [table]: { data: [row] } }));
  await expect(fetchDataQuality()).rejects.toThrow("incomplete");
});

it("refuses a refresh time no date can hold", async () => {
  const { data } = TABLES.data_quality_metrics;
  if (!Array.isArray(data)) throw new Error("No metrics to change");
  supabaseFake.respond(answer({
    data_quality_metrics: { data: data.map((row) => (row.key === "refreshed_at" ? { ...row, value: 1e15 } : row)) },
  }));
  await expect(fetchDataQuality()).rejects.toThrow("refreshed_at");
});

it("refuses a figure reported twice", async () => {
  const { data } = TABLES.data_quality_metrics;
  if (!Array.isArray(data)) throw new Error("No metrics to change");
  supabaseFake.respond(answer({ data_quality_metrics: { data: [...data, { key: "refreshed_at", value: 1e15 }] } }));
  await expect(fetchDataQuality()).rejects.toThrow("repeats");
});
