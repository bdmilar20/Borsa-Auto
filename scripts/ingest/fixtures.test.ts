// @vitest-environment node
//
// Parsers run against payloads captured from BaT (trimmed; see fixtures/), so a
// change in the real feed's field types shows up here and not in production.

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { parseListingsPage, toAuctionRow } from "./bat";
import { parseLivePayload, toLiveRow } from "./live";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const resultsPage = () => JSON.parse(fixture("bat-listings-filter.json")) as { items: Record<string, unknown>[] };

describe("listings-filter fixture", () => {
  it("validates every captured item and maps sold, bid-to and no-reserve results", () => {
    const page = parseListingsPage(resultsPage());
    expect(page.received).toBe(3);
    expect(page.items).toHaveLength(3);
    const rows = page.items.map((item) => toAuctionRow(item, null));
    expect(rows.map((r) => [r?.outcome, r?.has_reserve, r?.reserve_met])).toEqual([
      ["sold", true, true],
      ["bid_to", true, false],
      ["sold", false, true],
    ]);
    expect(rows[0]).toMatchObject({
      url: "https://bringatrailer.com/listing/1981-volvo-244/",
      title: "1981 Volvo 244 DL",
      sold_price: 10_250,
      sold_price_usd: 10_250,
      sold_date: "2026-12-10",
      // The feed sends no year; the insert trigger reads it from the URL.
      year: null,
      source: "bringatrailer",
    });
    expect(rows[2]?.mileage).toBe(49_000);
  });

  it("drops one malformed item and keeps the rest", () => {
    const body = resultsPage();
    body.items[1] = { ...body.items[1], current_bid: "112000" };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const page = parseListingsPage(body);
    expect(page.items.map((i) => i.id)).toEqual([127875007, 128239216]);
    // Paging still sees what BaT sent, so a dropped item cannot end the walk early.
    expect(page.received).toBe(3);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("throws when no item matches or the envelope changes, rather than ingesting nothing", () => {
    const body = resultsPage();
    for (const item of body.items) delete item.sold_text;
    expect(() => parseListingsPage(body)).toThrow(/changed shape/);
    expect(() => parseListingsPage({ results: [] })).toThrow(/changed shape/);
    expect(parseListingsPage({ items_total: 0, items: [] }).items).toEqual([]);
  });
});

describe("auctions page fixture", () => {
  const makes = new Map([
    ["ferrari", "Ferrari"],
    ["porsche", "Porsche"],
  ]);

  it("reads the embedded payload and keeps the cars, not the sign", () => {
    const items = parseLivePayload(fixture("bat-auctions-page.html"));
    expect(items).toHaveLength(3);
    const fetchedAt = new Date("2026-12-11T03:00:00Z");
    const rows = items.map((item) => toLiveRow(item, makes, fetchedAt));
    expect(rows[2]).toBeNull();
    expect(rows[0]).toMatchObject({
      bat_listing_id: 122707979,
      year: 1986,
      make: "Porsche",
      current_bid: 211_930,
      no_reserve: false,
      fetched_at: "2026-12-11T03:00:00.000Z",
    });
    expect(rows[0]?.thumbnail_url).not.toContain("?");
    expect(rows[1]).toMatchObject({ year: 2018, make: "Ferrari" });
  });
});
