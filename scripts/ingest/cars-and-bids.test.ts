import { describe, expect, it } from "vitest";
import { parseCarsAndBidsExport } from "./cars-and-bids.ts";

const result = {
  url: "https://carsandbids.com/auctions/ExampleId/2001-example-coupe",
  title: "2001 Example Coupe",
  make: "Example",
  model: "Coupe",
  year: 2001,
  ended_on: "2024-02-29",
  outcome: "bid_to",
  amount_usd: 21000,
  bid_count: 9,
};

describe("Cars & Bids export", () => {
  it("keeps a high bid distinct from a sale and deduplicates URL variants", () => {
    const lines = [result, {
      ...result,
      url: result.url + "/?ref=fixture#comments",
      bidder_name: "fixture",
    }];
    expect(parseCarsAndBidsExport(lines.map((row) => JSON.stringify(row)).join("\n"))).toEqual([{
      url: result.url,
      title: result.title,
      make: result.make,
      model: result.model,
      year: 2001,
      sold_date: "2024-02-29",
      outcome: "bid_to",
      sold_price: 21000,
      sold_price_usd: 21000,
      currency: "USD",
      has_reserve: null,
      reserve_met: false,
      bid_count: 9,
      mileage: null,
      source: "carsandbids",
    }]);
  });

  it("maps a completed no-reserve sale", () => {
    const input = { ...result, outcome: "sold", has_reserve: false };
    expect(parseCarsAndBidsExport(JSON.stringify(input))[0]).toMatchObject({
      outcome: "sold",
      reserve_met: true,
      has_reserve: false,
    });
  });

  it.each([
    [{ ended_on: "2025-02-29" }, "ended_on"],
    [{ outcome: "sold_after" }, "outcome"],
    [{ amount_usd: -10 }, "amount_usd"],
    [{ url: "https://bringatrailer.com/listing/example/" }, "url"],
    [{ has_reserve: false }, "has_reserve"],
  ])("reports invalid %j with a line number", (patch, field) => {
    expect(() => parseCarsAndBidsExport("\n" + JSON.stringify({ ...result, ...patch })))
      .toThrow(`Line 2: ${field}:`);
  });

  it("rejects conflicting outcomes for the same URL before any upload", () => {
    const input = [result, { ...result, outcome: "sold" }].map((row) => JSON.stringify(row)).join("\n");
    expect(() => parseCarsAndBidsExport(input)).toThrow(/^Line 2:.*Conflicting results/);
  });
});
