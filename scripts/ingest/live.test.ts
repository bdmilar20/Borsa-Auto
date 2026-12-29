import { afterEach, describe, expect, it, vi } from "vitest";
import { defined } from "../../src/test/defined";
import { deleteStale, fetchKnownMakes, makeFromUrl, parseLivePayload, slugifyMake, toLiveRow } from "./live";

const makes = new Map([
  ["mercedes-benz", "Mercedes-Benz"],
  ["austin-healey", "Austin-Healey"],
  ["land-rover", "Land Rover"],
  ["porsche", "Porsche"],
  ["pontiac", "Pontiac"],
  ["land", "Land"],
]);

const listing = (over: Record<string, unknown> = {}) => ({
  id: 1,
  url: "https://bringatrailer.com/listing/1975-pontiac-firebird-trans-am-19/",
  title: "1975 Pontiac Firebird Trans Am",
  year: 1975,
  current_bid: 30750,
  currency: "USD",
  noreserve: false,
  timestamp_end: 1_796_839_388,
  thumbnail_url: "https://bringatrailer.com/x.jpg?w=940",
  country_code: "US",
  excerpt: "A car.",
  active: true,
  ...over,
});

describe("parseLivePayload", () => {
  it("reads the object assigned on the auctions page", () => {
    const item = listing({ title: "a}b;c" });
    const html = `<script>\nvar auctionsCurrentInitialData = {"items":[${JSON.stringify(item)}],"locations":[]};\n</script>`;
    expect(parseLivePayload(html)).toEqual([item]);
  });

  it("throws rather than returning nothing when BaT changes the page", () => {
    expect(() => parseLivePayload("<html></html>")).toThrow(/changed the auctions page/);
  });
});

describe("makeFromUrl", () => {
  it("reads the make that follows the year", () => {
    expect(makeFromUrl("https://bringatrailer.com/listing/1975-pontiac-firebird-19/", makes)).toBe("Pontiac");
  });

  it("prefers the longest matching make, so Land Rover beats Land", () => {
    expect(makeFromUrl("https://bringatrailer.com/listing/1994-land-rover-defender-90-7/", makes)).toBe("Land Rover");
  });

  it("handles hyphenated makes", () => {
    expect(makeFromUrl("https://bringatrailer.com/listing/1991-mercedes-benz-560sec-97/", makes)).toBe("Mercedes-Benz");
  });

  it("returns null rather than guessing when no make matches", () => {
    expect(makeFromUrl("https://bringatrailer.com/listing/2020-karma-revero-gt-5/", makes)).toBeNull();
  });
});

describe("slugifyMake", () => {
  it("matches BaT's listing-slug spelling", () => {
    expect(slugifyMake("Mercedes-Benz")).toBe("mercedes-benz");
    expect(slugifyMake("Alfa Romeo")).toBe("alfa-romeo");
    expect(slugifyMake("Citroën")).toBe("citroen");
  });
});

describe("toLiveRow", () => {
  const now = new Date("2026-12-09T18:00:00Z");

  it("maps a running listing", () => {
    const row = defined(toLiveRow(listing(), makes, now));
    expect(row).toMatchObject({
      bat_listing_id: 1,
      year: 1975,
      make: "Pontiac",
      current_bid: 30750,
      no_reserve: false,
      country_code: "US",
    });
    expect(row.thumbnail_url).toBe("https://bringatrailer.com/x.jpg");
    expect(row.ends_at).toBe(new Date(1_796_839_388_000).toISOString());
    expect(row.fetched_at).toBe(now.toISOString());
  });

  it("drops a lot with no year: BaT sets it on vehicles only", () => {
    expect(toLiveRow(listing({ year: null, title: "Illuminated Phillips 66 Sign" }), makes, now)).toBeNull();
    expect(toLiveRow(listing({ year: "" }), makes, now)).toBeNull();
    expect(toLiveRow(listing({ url: "http://bringatrailer.com/listing/1" }), makes, now)).toBeNull();
    expect(toLiveRow(listing({ url: "javascript:alert(1)" }), makes, now)).toBeNull();
  });

  it("drops anything not running", () => {
    expect(toLiveRow(listing({ active: false }), makes, now)).toBeNull();
    expect(toLiveRow(listing({ timestamp_end: null }), makes, now)).toBeNull();
  });

  it("treats a zero or missing bid as no bid, not as a price of zero", () => {
    expect(defined(toLiveRow(listing({ current_bid: 0 }), makes, now)).current_bid).toBeNull();
  });

  it("decodes entities in titles", () => {
    expect(defined(toLiveRow(listing({ title: "1988 GMC Jimmy 4&#215;4" }), makes, now)).title).toBe("1988 GMC Jimmy 4×4");
  });
});

describe("fetchKnownMakes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pages in a fixed order, so no make is skipped between pages", async () => {
    const fetchMock = vi.fn(async (_url: string) => Response.json([{ make: "Porsche" }]));
    vi.stubGlobal("fetch", fetchMock);
    expect([...(await fetchKnownMakes({ url: "https://example.test", secretKey: "secret" }))]).toEqual([["porsche", "Porsche"]]);
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get("order")).toBe("slug");
  });
});

describe("deleteStale", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the same cutoff when a stale-row delete is retried", async () => {
    const fetchMock = vi.fn(async () => Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    const cutoff = new Date("2026-12-09T18:00:00.000Z");
    await deleteStale({ url: "https://example.test", secretKey: "secret" }, cutoff);
    await deleteStale({ url: "https://example.test", secretKey: "secret" }, cutoff);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://example.test/rest/v1/live_auctions?fetched_at=lt.2026-12-09T18%3A00%3A00.000Z",
      "https://example.test/rest/v1/live_auctions?fetched_at=lt.2026-12-09T18%3A00%3A00.000Z",
    ]);
  });
});
