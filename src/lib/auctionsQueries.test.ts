import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allArgsOf, argsOf, rangeOf, supabaseFake, type Call } from "@/test/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

import {
  fetchActiveModels,
  fetchAuctionResults,
  fetchCollectorIndex,
  fetchLiveAuctions,
  fetchMarketModels,
  fetchMarketSnapshot,
  fetchModelDrivers,
  fetchModelPhoto,
  fetchModelSales,
  fetchTopSales,
} from "@/lib/auctionsQueries";

const NOW = new Date("2026-12-11T12:00:00Z");

const statsRow = (i: number, over: object = {}) => ({
  slug: `make/model-${String(i).padStart(4, "0")}`,
  make: "Make",
  model: `Model ${i}`,
  year_min: 1970,
  year_max: 1975,
  sales_total: 10,
  sales_12m: 2,
  last_sale_date: "2026-11-30",
  first_month: "2026-10-01",
  monthly_median: [10_000, 11_000, 12_000],
  monthly_count: null,
  parent_slug: null,
  ...over,
});

const saleRow = (over: object = {}) => ({
  id: 1,
  title: "1973 Porsche 911",
  year: 1973,
  make: "Porsche",
  model: "911",
  sold_price_usd: 100_000,
  sold_date: "2026-12-01",
  outcome: "sold",
  mileage: 50_000,
  url: "https://example.com/1",
  ...over,
});

beforeEach(() => {
  supabaseFake.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("fetchMarketModels", () => {
  it("pages past PostgREST's 1,000-row cap until a short page", async () => {
    supabaseFake.respond((call) => {
      const [from] = rangeOf(call);
      const n = from === 0 ? 1000 : from === 1000 ? 1000 : 7;
      return { data: Array.from({ length: n }, (_, i) => statsRow(from + i)) };
    });
    const models = await fetchMarketModels();
    expect(models).toHaveLength(2007);
    expect(supabaseFake.callsTo("model_price_stats").map(rangeOf)).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("asks once more after an exactly full page, and stops on the empty one", async () => {
    supabaseFake.respond((call) => ({
      data: rangeOf(call)[0] === 0 ? Array.from({ length: 1000 }, (_, i) => statsRow(i)) : [],
    }));
    expect(await fetchMarketModels()).toHaveLength(1000);
    expect(supabaseFake.callsTo("model_price_stats")).toHaveLength(2);
  });

  it("drops rows with no price history or no make/model, and prices the rest from the latest month", async () => {
    supabaseFake.respond(() => ({
      data: [
        statsRow(1),
        statsRow(2, { monthly_median: [] }),
        statsRow(3, { monthly_median: null }),
        statsRow(4, { make: null }),
        statsRow(5, { model: "" }),
      ],
    }));
    const models = await fetchMarketModels();
    expect(models.map((m) => m.id)).toEqual(["make/model-0001"]);
    expect(models[0].avgPrice).toBe(12_000);
    expect(models[0].priceHistory.slice(-1)[0]).toBe(models[0].avgPrice);
  });

  it("treats a null page as the end", async () => {
    supabaseFake.respond(() => ({ data: null }));
    expect(await fetchMarketModels()).toEqual([]);
  });

  it("throws the database error rather than returning a partial list", async () => {
    const error = { code: "57014", message: "canceling statement due to statement timeout" };
    supabaseFake.respond((call) => (rangeOf(call)[0] === 0 ? { data: Array.from({ length: 1000 }, (_, i) => statsRow(i)) } : { error }));
    await expect(fetchMarketModels()).rejects.toBe(error);
  });
});

describe("fetchActiveModels", () => {
  it("filters on twelve-month sales, and on the make only when one is given", async () => {
    await fetchActiveModels(24, "Porsche");
    await fetchActiveModels(24);
    const [withMake, without] = supabaseFake.callsTo("model_price_stats");
    expect(argsOf(withMake, "gte")).toEqual(["sales_12m", 24]);
    expect(argsOf(withMake, "eq")).toEqual(["make", "Porsche"]);
    expect(argsOf(without, "gte")).toEqual(["sales_12m", 24]);
    expect(argsOf(without, "eq")).toBeUndefined();
  });
});

describe("sales rows", () => {
  it("keep sold and bid-to results, and drop any without a price, date or outcome", async () => {
    supabaseFake.respond(() => ({
      data: [
        saleRow({ id: 1 }),
        saleRow({ id: 2, outcome: "bid_to", sold_price_usd: 80_000 }),
        saleRow({ id: 3, sold_price_usd: null }),
        saleRow({ id: 4, sold_price_usd: 0 }),
        saleRow({ id: 5, sold_date: null }),
        saleRow({ id: 6, outcome: null }),
      ],
    }));
    const sales = await fetchModelSales("porsche/911");
    expect(sales.map((s) => [s.id, s.outcome, s.soldPrice])).toEqual([
      [1, "sold", 100_000],
      [2, "bid_to", 80_000],
    ]);
    expect(sales[0]).toMatchObject({ soldDate: "2026-12-01", mileage: 50_000, url: "https://example.com/1" });
  });

  it("are empty when the query returns no data", async () => {
    supabaseFake.respond(() => ({ data: null }));
    expect(await fetchModelSales("porsche/911")).toEqual([]);
  });

  it("for a model are newest first and limited", async () => {
    await fetchModelSales("porsche/911", 20);
    const [call] = supabaseFake.callsTo("auctions");
    expect(argsOf(call, "eq")).toEqual(["model_slug", "porsche/911"]);
    expect(argsOf(call, "order")).toEqual(["sold_date", { ascending: false }]);
    expect(argsOf(call, "limit")).toEqual([20]);
  });
});

describe("fetchTopSales", () => {
  it("ranks a make's sold cars by price over the last 365 days", async () => {
    await fetchTopSales("Ferrari");
    const [call] = supabaseFake.callsTo("auctions");
    expect(allArgsOf(call, "eq")).toEqual([
      ["make", "Ferrari"],
      ["outcome", "sold"],
    ]);
    expect(argsOf(call, "gte")).toEqual(["sold_date", "2025-12-11"]);
    expect(argsOf(call, "order")).toEqual(["sold_price_usd", { ascending: false }]);
    expect(argsOf(call, "limit")).toEqual([3]);
  });
});

describe("fetchMarketSnapshot", () => {
  const byOutcome = (call: Call) => allArgsOf(call, "eq").find(([k]) => k === "outcome")?.[1];
  const isCount = (call: Call) => (argsOf(call, "select")?.[1] as { head?: boolean } | undefined)?.head === true;

  it("combines the sold and bid-to counts with the year's top sale", async () => {
    supabaseFake.respond((call) =>
      isCount(call)
        ? { count: byOutcome(call) === "sold" ? 1200 : 300 }
        : { data: [saleRow({ id: 9, sold_price_usd: 2_500_000 })] },
    );
    const snap = await fetchMarketSnapshot();
    expect(snap.sales12m).toBe(1200);
    expect(snap.bidTo12m).toBe(300);
    expect(snap.topSale).toMatchObject({ id: 9, soldPrice: 2_500_000 });
  });

  it("has no top sale when nothing sold, and passes unknown counts through as null", async () => {
    supabaseFake.respond(() => ({ data: [], count: null }));
    expect(await fetchMarketSnapshot()).toEqual({ sales12m: null, bidTo12m: null, topSale: null });
  });

  it("fails if any of its three reads fails", async () => {
    const error = { code: "57014" };
    supabaseFake.respond((call) => (isCount(call) && byOutcome(call) === "bid_to" ? { error } : { data: [], count: 1 }));
    await expect(fetchMarketSnapshot()).rejects.toBe(error);
  });
});

describe("fetchCollectorIndex", () => {
  it("is null with no published rows", async () => {
    supabaseFake.respond(() => ({ data: [] }));
    expect(await fetchCollectorIndex()).toBeNull();
  });

  it("reads PostgREST's string numerics, and ends on the latest month", async () => {
    supabaseFake.respond(() => ({
      data: [
        { month_start: "2026-11-01", level: "91.34", constituents: 300, window_sales: 5000, max_weight_share: 0.02, published: true, provisional: true },
        { month_start: "2026-10-01", level: "90.10", constituents: 298, window_sales: 4900, max_weight_share: 0.02, published: true, provisional: false },
      ],
    }));
    const index = await fetchCollectorIndex();
    expect(index?.levels).toEqual([90.1, 91.34]);
    expect(index?.latest).toMatchObject({ month: "2026-11-01", provisional: true });
  });
});

describe("single-row reads", () => {
  it("give null for a model with no drivers or no curated photo", async () => {
    supabaseFake.respond(() => ({ data: [] }));
    expect(await fetchModelDrivers("porsche/911")).toBeNull();
    supabaseFake.respond(() => ({ data: null }));
    expect(await fetchModelPhoto("porsche/911")).toBeNull();
  });
});

describe("fetchLiveAuctions", () => {
  it("asks only for vehicles, soonest ending first", async () => {
    supabaseFake.respond(() => ({ data: [] }));
    await fetchLiveAuctions();
    const [call] = supabaseFake.callsTo("live_auctions");
    expect(argsOf(call, "eq")).toEqual(["is_vehicle", true]);
    expect(argsOf(call, "order")).toEqual(["ends_at"]);
  });
});

describe("fetchAuctionResults", () => {
  it("applies no make or date filter for all/all, but always leaves out unsold and non-vehicle lots", async () => {
    await fetchAuctionResults("all", "all");
    const [call] = supabaseFake.callsTo("auctions");
    expect(argsOf(call, "ilike")).toBeUndefined();
    expect(argsOf(call, "gte")).toBeUndefined();
    expect(argsOf(call, "eq")).toEqual(["outcome", "sold"]);
    expect(argsOf(call, "neq")).toEqual(["source", "bringatrailer-non-vehicle"]);
  });

  it("matches the make loosely and cuts off at the window's start", async () => {
    await fetchAuctionResults("Porsche", "30");
    const [call] = supabaseFake.callsTo("auctions");
    expect(argsOf(call, "ilike")).toEqual(["make", "%Porsche%"]);
    expect(argsOf(call, "gte")).toEqual(["sold_date", "2026-11-11"]);
  });

  it("is empty when the query returns no data", async () => {
    supabaseFake.respond(() => ({ data: null }));
    expect(await fetchAuctionResults("all", "all")).toEqual([]);
  });
});
