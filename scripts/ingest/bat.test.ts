import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decodeEntities,
  MIN_DIRECTORY_MODELS,
  fetchKeywordPages,
  fetchListingModel,
  fetchModelDirectory,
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

describe("fetchModelDirectory", () => {
  it("stops the run when the page lists no models", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>redesigned</html>")));
    try {
      await expect(fetchModelDirectory()).rejects.toThrow("no models");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("pages that came back incomplete", () => {
  const cards = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      `<a class="previous-listing-image-link" href="https://bringatrailer.com/make/model-${i}/"><img alt="Make Model ${i}" /></a>`,
    ).join("");
  const answer = (html: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(html)));
  afterEach(() => vi.unstubAllGlobals());

  it("accepts a whole directory", async () => {
    answer(`<html>${cards(MIN_DIRECTORY_MODELS)}</html><!-- cached -->`);
    expect(await fetchModelDirectory()).toHaveLength(MIN_DIRECTORY_MODELS);
  });

  it.each([
    ["cut off after one model", cards(1), "cut short"],
    ["cut off after most models", cards(MIN_DIRECTORY_MODELS), "cut short"],
    ["whole but nearly empty", `${cards(1)}</html>`, "with 1 models"],
  ])("refuses a directory that is %s", async (_name, html, message) => {
    answer(`<html>${html}`);
    await expect(fetchModelDirectory()).rejects.toThrow(message);
  });

  it("rejects maintenance HTML for a listing", async () => {
    answer("<html><body>Maintenance</body></html>");
    await expect(fetchListingModel(listing.url, new Map())).rejects.toThrow();
  });

  it("rejects maintenance HTML for a model", async () => {
    answer("<html><body>Maintenance</body></html>");
    await expect(fetchKeywordPages(model)).rejects.toThrow();
  });

  it.each([
    ["its own address", `<link rel="canonical" href="${listing.url}"><meta property="og:url" content="${listing.url}"/>`],
    ["shared styles", "<style>.single-listing{} .single-bat-listing{} [data-listing-intro-id]{}</style>"],
    ["a menu link to a known model", '<a href="https://bringatrailer.com/porsche/993/">993</a>'],
  ])("rejects maintenance HTML that has %s", async (_name, html) => {
    answer(`<html>${html}<body>Maintenance</body></html>`);
    await expect(fetchListingModel(listing.url, new Map([["porsche/993", model]]))).rejects.toThrow("without a listing");
  });

  it("ignores a filter for another kind of page", async () => {
    const other = '"base_filter":{"keyword_pages":[],"items_type":"listing"}';
    answer(`<html>${other}</html>`);
    await expect(fetchKeywordPages(model)).rejects.toThrow("without a model filter");
    answer(`<html>${other} "base_filter":{"keyword_pages":[12],"items_type":"model"}</html>`);
    expect(await fetchKeywordPages(model)).toEqual([12]);
  });

  it("accepts listing pages with and without a known model", async () => {
    answer(`<html><div class="listing-intro " data-listing-intro-id="123056422" data-current-user-id="0"></div><a href="https://bringatrailer.com/porsche/993/">993</a></html>`);
    expect(await fetchListingModel(listing.url, new Map([["porsche/993", model]]))).toBe(model);
    expect(await fetchListingModel(listing.url, new Map())).toBeNull();
  });

  it("accepts populated and explicitly empty keyword filters", async () => {
    answer('<html>"base_filter":{"keyword_pages":[65064925,12],"items_type":"model"}</html>');
    expect(await fetchKeywordPages(model)).toEqual([65064925, 12]);
    answer('<html>"base_filter":{"keyword_pages":[]}</html>');
    expect(await fetchKeywordPages(model)).toEqual([]);
  });

  it("accepts a listing page that quotes its ID with single quotes", async () => {
    answer("<html><div class='listing-intro' data-listing-intro-id='123056422'></div></html>");
    expect(await fetchListingModel(listing.url, new Map())).toBeNull();
  });

  it.each([
    ["nested", '{"keyword_pages":[12],"items_type":"model","sort":{"by":"date","label":"a } b"}}'],
    ["nested first", '{"sort":{"by":"date"},"keyword_pages":[12]}'],
  ])("reads a model filter with a %s field", async (_name, filter) => {
    answer(`<html>"base_filter":${filter}</html>`);
    expect(await fetchKeywordPages(model)).toEqual([12]);
  });

  it.each([
    ["only commas", '{"keyword_pages":[,,]}'],
    ["a trailing comma", '{"keyword_pages":[12,]}'],
    ["a null ID", '{"keyword_pages":[null]}'],
    ["no list", '{"keyword_pages":null}'],
    ["a null type", '{"keyword_pages":[],"items_type":null}'],
    ["a repeated list", '{"keyword_pages":[12],"keyword_pages":[]}'],
    ["a repeated list, escaped", '{"keyword_pages":[12],"keyword\\u005fpages":[]}'],
    ["a repeated type", '{"keyword_pages":[12],"items_type":"make","items_type":"model"}'],
    ["no end", '{"keyword_pages":[12]'],
  ])("rejects a model filter with %s", async (_name, filter) => {
    answer(`<html>"base_filter":${filter}</html>`);
    await expect(fetchKeywordPages(model)).rejects.toThrow("without a model filter");
  });

  it("refuses a listing or model page that is cut off", async () => {
    answer("<html><body>");
    await expect(fetchListingModel(listing.url, new Map())).rejects.toThrow("cut short");
    await expect(fetchKeywordPages(model)).rejects.toThrow("cut short");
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

  it("drops a listing whose url is not https, which the table would refuse", () => {
    expect(toAuctionRow({ ...listing, url: "javascript:alert(1)" }, model)).toBeNull();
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

describe("decodeEntities", () => {
  it("decodes the entities BaT titles actually carry", () => {
    expect(decodeEntities("2022 Mercedes-AMG G63 4&#215;4&#178;")).toBe("2022 Mercedes-AMG G63 4×4²");
    expect(decodeEntities("1968 Shelby Cobra GT500KR &#8220;King of the Road&#8221;")).toBe(
      "1968 Shelby Cobra GT500KR “King of the Road”",
    );
    expect(decodeEntities("18&#8243; Wheels, 5&#8242; Bed, &#8216;Cuda")).toBe("18″ Wheels, 5′ Bed, ‘Cuda");
  });

  it("decodes hex and named entities, once", () => {
    expect(decodeEntities("Alfa Romeo Giulia &#x2013; Sprint &amp; Spider")).toBe("Alfa Romeo Giulia – Sprint & Spider");
    expect(decodeEntities("&amp;#215;")).toBe("&#215;");
  });

  it("turns a non-breaking space into a space", () => {
    expect(decodeEntities("911&nbsp;Turbo &#160;S")).toBe("911 Turbo  S");
  });

  it("leaves unknown names, invalid code points and bare ampersands alone", () => {
    expect(decodeEntities("Rock &bogus; Roll &#0; &#xD800; AT&T")).toBe("Rock &bogus; Roll &#0; &#xD800; AT&T");
  });
});
