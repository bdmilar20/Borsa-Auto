import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allArgsOf, argsOf, rangeOf, supabaseFake } from "@/test/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

import { fetchModelSalesHistory } from "@/lib/salesQueries";

const row = (id: number, over: object = {}) => ({
  id,
  title: `Sale ${id}`,
  year: 1990,
  make: "BMW",
  model: "M3",
  sold_price_usd: 50_000 + id,
  sold_date: "2026-10-01",
  outcome: "sold",
  mileage: null,
  url: null,
  ...over,
});
const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => row(from + i));

beforeEach(() => {
  supabaseFake.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("fetchModelSalesHistory", () => {
  it("reads only the model's priced sales over five years and a month, newest first", async () => {
    await fetchModelSalesHistory("bmw/e30-m3");
    const [call] = supabaseFake.callsTo("auctions");
    expect(allArgsOf(call, "eq")).toEqual([
      ["model_slug", "bmw/e30-m3"],
      ["is_priced", true],
    ]);
    expect(argsOf(call, "gte")).toEqual(["sold_date", "2021-11-11"]);
    expect(allArgsOf(call, "order")).toEqual([
      ["sold_date", { ascending: false }],
      ["id", { ascending: false }],
    ]);
  });

  it("is complete and empty for a model with no sales", async () => {
    supabaseFake.respond(() => ({ data: null }));
    expect(await fetchModelSalesHistory("bmw/e30-m3")).toEqual({ sales: [], complete: true });
  });

  it("keeps a single sale", async () => {
    supabaseFake.respond(() => ({ data: [row(1)] }));
    const { sales, complete } = await fetchModelSalesHistory("bmw/e30-m3");
    expect(complete).toBe(true);
    expect(sales).toEqual([
      expect.objectContaining({ id: 1, soldPrice: 50_001, soldDate: "2026-10-01", outcome: "sold" }),
    ]);
  });

  it("drops rows without a price, date or outcome", async () => {
    supabaseFake.respond(() => ({
      data: [row(1), row(2, { sold_price_usd: null }), row(3, { sold_date: null }), row(4, { outcome: null }), row(5, { outcome: "bid_to" })],
    }));
    const { sales } = await fetchModelSalesHistory("bmw/e30-m3");
    expect(sales.map((s) => s.id)).toEqual([1, 5]);
  });

  it("pages until a short page and stays complete", async () => {
    supabaseFake.respond((call) => {
      const [from] = rangeOf(call);
      return { data: page(from, from === 0 ? 1000 : 250) };
    });
    const { sales, complete } = await fetchModelSalesHistory("bmw/e30-m3");
    expect(sales).toHaveLength(1250);
    expect(complete).toBe(true);
    expect(supabaseFake.callsTo("auctions").map(rangeOf)).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("stops at five full pages and says the history may be cut short", async () => {
    supabaseFake.respond((call) => ({ data: page(rangeOf(call)[0], 1000) }));
    const { sales, complete } = await fetchModelSalesHistory("bmw/e30-m3");
    expect(sales).toHaveLength(5000);
    expect(complete).toBe(false);
    expect(supabaseFake.callsTo("auctions")).toHaveLength(5);
  });

  it("is still complete when the fifth page is short", async () => {
    supabaseFake.respond((call) => {
      const [from] = rangeOf(call);
      return { data: page(from, from === 4000 ? 10 : 1000) };
    });
    const { sales, complete } = await fetchModelSalesHistory("bmw/e30-m3");
    expect(sales).toHaveLength(4010);
    expect(complete).toBe(true);
  });

  it("throws the database error", async () => {
    const error = { code: "57014" };
    supabaseFake.respond(() => ({ error }));
    await expect(fetchModelSalesHistory("bmw/e30-m3")).rejects.toBe(error);
  });
});
