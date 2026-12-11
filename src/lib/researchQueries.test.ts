import { beforeEach, describe, expect, it, vi } from "vitest";
import { allArgsOf, argsOf, rangeOf, supabaseFake, type Call } from "@/test/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

import {
  fetchMakeIndexes,
  fetchPriceBands,
  fetchScopeMembers,
  fetchScopeStats,
  fetchSummaryStats,
  fetchTopSales,
} from "@/lib/researchQueries";
import { PRICE_BANDS, type Scope } from "@/lib/researchBrief";

const PORSCHE: Scope = { kind: "make", key: "Porsche" };

const stats = (period: string, start: string, over: object = {}) => ({
  period,
  period_start: start,
  period_end: "2026-11-01",
  kind: "make",
  key: "Porsche",
  sold: 100,
  bid_to: 25,
  median_price: "85000",
  sold_usd: "9500000",
  models: 40,
  ...over,
});

const indexRow = (make: string, month: string, level: number | string) => ({
  make,
  month_start: month,
  level,
  constituents: 20,
  window_sales: 300,
  published: true,
  provisional: false,
});

const eqs = (call: Call) => Object.fromEntries(allArgsOf(call, "eq") as [string, unknown][]);

beforeEach(() => supabaseFake.reset());

describe("fetchSummaryStats", () => {
  it("groups the trailing-twelve-month rows by scope", async () => {
    supabaseFake.respond(() => ({
      data: [
        stats("ttm", "2025-12-01"),
        stats("prior_ttm", "2024-12-01", { sold: 90 }),
        stats("ttm", "2025-12-01", { kind: "segment", key: "Blue Chip", sold: 50 }),
      ],
    }));
    const byScope = await fetchSummaryStats();
    expect([...byScope.keys()].sort()).toEqual(["make:Porsche", "segment:Blue Chip"]);
    expect(byScope.get("make:Porsche")?.ttm).not.toBeNull();
    expect(byScope.get("make:Porsche")?.priorTtm).not.toBeNull();
    expect(byScope.get("segment:Blue Chip")?.priorTtm).toBeNull();
    expect(argsOf(supabaseFake.calls[0], "in")).toEqual(["period", ["ttm", "prior_ttm"]]);
  });

  it("is empty with no rows", async () => {
    supabaseFake.respond(() => ({ data: null }));
    expect((await fetchSummaryStats()).size).toBe(0);
  });
});

describe("fetchScopeStats", () => {
  it("is null for a scope with no rows", async () => {
    supabaseFake.respond(() => ({ data: [] }));
    expect(await fetchScopeStats(PORSCHE)).toBeNull();
    expect(eqs(supabaseFake.calls[0])).toEqual({ kind: "make", key: "Porsche" });
  });

  it("returns monthly rows oldest first, apart from the twelve-month totals", async () => {
    supabaseFake.respond(() => ({
      data: [stats("month", "2026-11-01"), stats("ttm", "2025-12-01"), stats("month", "2026-09-01"), stats("month", "2026-10-01")],
    }));
    const s = await fetchScopeStats(PORSCHE);
    expect(s?.months).toHaveLength(3);
    const starts = s?.months.map((m) => m.start);
    expect(starts).toEqual([...(starts ?? [])].sort());
    expect(s?.ttm).not.toBeNull();
  });

  it("throws the database error", async () => {
    const error = { code: "PGRST000" };
    supabaseFake.respond(() => ({ error }));
    await expect(fetchScopeStats(PORSCHE)).rejects.toBe(error);
  });
});

describe("fetchMakeIndexes", () => {
  it("pages through the view and groups each make's months in order", async () => {
    supabaseFake.respond((call) => {
      const [from] = rangeOf(call);
      if (from === 0) return { data: Array.from({ length: 1000 }, (_, i) => indexRow("Audi", `2020-01-${String((i % 28) + 1).padStart(2, "0")}`, 100)) };
      return { data: [indexRow("Porsche", "2026-11-01", "104.2"), indexRow("Porsche", "2026-10-01", "103.0")] };
    });
    const byMake = await fetchMakeIndexes();
    expect(supabaseFake.calls.map(rangeOf)).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(byMake.get("Audi")).toHaveLength(1000);
    expect(byMake.get("Porsche")?.map((p) => [p.month, p.level])).toEqual([
      ["2026-10-01", 103],
      ["2026-11-01", 104.2],
    ]);
  });

  it("filters to the makes asked for, and not otherwise", async () => {
    await fetchMakeIndexes(["Porsche", "BMW"]);
    await fetchMakeIndexes();
    expect(argsOf(supabaseFake.calls[0], "in")).toEqual(["make", ["Porsche", "BMW"]]);
    expect(argsOf(supabaseFake.calls[1], "in")).toBeUndefined();
  });

  it("leaves out a month whose level is not a number", async () => {
    supabaseFake.respond(() => ({ data: [indexRow("Lotus", "2026-10-01", "n/a"), indexRow("Lotus", "2026-11-01", 99)] }));
    expect((await fetchMakeIndexes()).get("Lotus")?.map((p) => p.month)).toEqual(["2026-11-01"]);
  });
});

describe("fetchTopSales (research)", () => {
  it("reads the trailing twelve months by default, and one month when given", async () => {
    await fetchTopSales(PORSCHE);
    await fetchTopSales(PORSCHE, "2026-11-01");
    const [ttm, month] = supabaseFake.calls;
    expect(eqs(ttm)).toEqual({ kind: "make", key: "Porsche", period: "ttm" });
    expect(eqs(month)).toEqual({ kind: "make", key: "Porsche", period: "month", period_start: "2026-11-01" });
    expect(argsOf(ttm, "order")).toEqual(["rank"]);
  });

  it("turns string prices into numbers and names the car without repeating the make", async () => {
    supabaseFake.respond(() => ({
      data: [
        { period: "ttm", period_start: "2025-12-01", kind: "make", key: "Ford", rank: 1, id: 7, slug: "ford/gt", make: "Ford", model: "Ford GT", year: 2006, title: "2006 Ford GT", url: null, price: "1100000", sold_date: "2026-05-01" },
      ],
    }));
    const [top] = await fetchTopSales({ kind: "make", key: "Ford" });
    expect(top.price).toBe(1_100_000);
    expect(top.name).toBe("2006 Ford GT");
  });
});

describe("fetchPriceBands", () => {
  it("always gives one count per band, zero where the view has no row", async () => {
    supabaseFake.respond(() => ({ data: [{ band: 2, sold: 40 }, { band: 7, sold: 3 }] }));
    const counts = await fetchPriceBands(PORSCHE);
    expect(counts).toHaveLength(PRICE_BANDS.length);
    expect(counts[2]).toBe(40);
    expect(counts[7]).toBe(3);
    expect(counts.filter((n) => n > 0)).toHaveLength(2);
  });

  it("is all zeros with no rows, and ignores a band outside the scale", async () => {
    supabaseFake.respond(() => ({ data: [{ band: 8, sold: 5 }, { band: -1, sold: 5 }] }));
    expect(await fetchPriceBands(PORSCHE, "2026-11-01")).toEqual(PRICE_BANDS.map(() => 0));
    expect(eqs(supabaseFake.calls[0])).toMatchObject({ period: "month", period_start: "2026-11-01" });
  });
});

describe("fetchScopeMembers", () => {
  it("collects slugs across pages and skips nulls", async () => {
    supabaseFake.respond((call) => {
      const [from] = rangeOf(call);
      return from === 0
        ? { data: Array.from({ length: 1000 }, (_, i) => ({ slug: i === 0 ? null : `m/${i}` })) }
        : { data: [{ slug: "porsche/911" }] };
    });
    const members = await fetchScopeMembers({ kind: "segment", key: "Blue Chip" });
    expect(members.size).toBe(1000);
    expect(members.has("porsche/911")).toBe(true);
    expect([...members].some((s) => s === null)).toBe(false);
  });
});
