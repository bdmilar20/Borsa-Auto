import { describe, expect, it } from "vitest";
import {
  parseKeywordPages,
  parseListingModel,
  parseMileage,
  parseModelDirectory,
  splitMakeModel,
  toAuctionRow,
  type BatListing,
  type BatModel,
} from "./bat";

const model: BatModel = { makeSlug: "porsche", modelSlug: "993", name: "Porsche 993 911 Carrera" };

const listing: BatListing = {
  id: 1,
  url: "https://bringatrailer.com/listing/1995-porsche-911-carrera-12/",
  title: "34k-Mile 1995 Porsche 911 Carrera Coupe 6-Speed",
  year: null,
  current_bid: 98_000,
  currency: "USD",
  noreserve: false,
  timestamp_end: 1_796_766_420,
  sold_text: "Sold for USD $98,000 <span> on 12/8/2026 </span>",
  country_code: "US",
  thumbnail_url: "https://bringatrailer.com/wp-content/uploads/a.jpg?w=470&h=318&crop=1",
  excerpt: null,
};

describe("parseModelDirectory", () => {
  it("reads slugs and decodes names from model cards", () => {
    const html = `<a class="previous-listing-image-link" href="https://bringatrailer.com/ac/ace-aceca/">
      <img src="x.png" alt="AC Ace &#038; Aceca" /></a>`;
    expect(parseModelDirectory(html)).toEqual([
      { makeSlug: "ac", modelSlug: "ace-aceca", name: "AC Ace & Aceca" },
    ]);
  });
});

describe("parseKeywordPages", () => {
  it("reads IDs from the embedded base_filter", () => {
    expect(parseKeywordPages(`x "base_filter":{"keyword_pages":[65064925,12],"items_type":"model"}`)).toEqual([
      65064925, 12,
    ]);
  });

  it("returns nothing when the page has no filter", () => {
    expect(parseKeywordPages("<html></html>")).toEqual([]);
  });
});

describe("splitMakeModel", () => {
  it("splits on the make slug, including hyphenated makes", () => {
    expect(splitMakeModel("Mercedes-Benz 300SL Roadster", "mercedes-benz")).toEqual({
      make: "Mercedes-Benz",
      model: "300SL Roadster",
    });
    expect(splitMakeModel("Land Rover Defender 110", "land-rover")).toEqual({
      make: "Land Rover",
      model: "Defender 110",
    });
  });
});

describe("parseMileage", () => {
  it.each([
    ["34k-Mile 1995 Porsche 911", 34_000],
    ["now shows 81,000 miles", 81_000],
    ["2.5k miles", 2_500],
    ["1995 Porsche 911 Carrera", null],
  ])("%s -> %s", (text, expected) => {
    expect(parseMileage(text)).toBe(expected);
  });
});

describe("toAuctionRow", () => {
  it("maps a sold listing", () => {
    expect(toAuctionRow(listing, model)).toMatchObject({
      make: "Porsche",
      model: "993 911 Carrera",
      year: null,
      sold_price: 98_000,
      sold_price_usd: 98_000,
      outcome: "sold",
      reserve_met: true,
      has_reserve: true,
      mileage: 34_000,
      sold_date: "2026-12-08",
      photo_url: "https://bringatrailer.com/wp-content/uploads/a.jpg",
      bat_model_slug: "porsche/993",
    });
  });

  it("keeps a reserve-not-met high bid as bid_to", () => {
    const row = toAuctionRow({ ...listing, sold_text: "Bid to USD $80,000 <span> on 12/8/2026 </span>" }, model);
    expect(row).toMatchObject({ outcome: "bid_to", reserve_met: false, sold_price: 98_000 });
  });

  it("leaves USD price empty for other currencies instead of guessing a rate", () => {
    expect(toAuctionRow({ ...listing, currency: "GBP" }, model)?.sold_price_usd).toBeNull();
  });

  it("drops withdrawn listings", () => {
    expect(toAuctionRow({ ...listing, sold_text: "Withdrawn on 12/8/2026" }, model)).toBeNull();
  });
});

describe("parseListingModel", () => {
  const models = new Map([["porsche/993", model]]);

  it("returns the first linked page that is a known model", () => {
    const html = `<a href="https://bringatrailer.com/location/germany/">DE</a>
      <a href="https://bringatrailer.com/porsche/993/">Porsche 993</a>`;
    expect(parseListingModel(html, models)).toBe(model);
  });

  it("returns null when no model page is linked", () => {
    expect(parseListingModel(`<a href="https://bringatrailer.com/editorial/x/">x</a>`, models)).toBeNull();
  });
});

describe("toAuctionRow without a model page", () => {
  it("leaves make and model for the insert trigger to derive", () => {
    expect(toAuctionRow(listing, null)).toMatchObject({ make: null, model: null, bat_model_slug: null });
  });
});
