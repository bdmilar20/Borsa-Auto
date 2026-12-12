// Client for Bring a Trailer's completed-auction data.
//
// BaT has no public API. Its results pages load from an undocumented WordPress
// REST route, `listings-filter`, which this module calls directly. Two limits
// shape everything else here:
//   - `per_page` is capped at 60 (higher values return HTTP 400).
//   - A single query returns at most ~10,000 items; later pages come back
//     empty. Full history therefore has to be walked one model page at a time.

import { fetchWithRetry } from "./http.ts";
import { either, isBoolean, isNumber, isString, nullable, validItems, type Shape } from "./shape.ts";

const BASE_URL = "https://bringatrailer.com";
const LISTINGS_FILTER = `${BASE_URL}/wp-json/bringatrailer/1.0/data/listings-filter`;
export const USER_AGENT = "BorsaAutoIngest/0.1 (+https://www.borsaauto.com)";
export const MAX_PER_PAGE = 60;

export interface BatModel {
  makeSlug: string;
  modelSlug: string;
  /** Display name as BaT writes it, e.g. "Porsche 993 911 Carrera". */
  name: string;
}

/** The subset of a `listings-filter` item that ingest relies on. */
export interface BatListing {
  id: number;
  url: string;
  title: string;
  year: string | number | null;
  current_bid: number;
  currency: string;
  noreserve: boolean;
  timestamp_end: number;
  sold_text: string;
  country_code: string | null;
  thumbnail_url: string | null;
  excerpt: string | null;
}

const LISTING_SHAPE: Shape<BatListing> = {
  id: isNumber,
  url: isString,
  title: isString,
  year: nullable(either(isString, isNumber)),
  current_bid: isNumber,
  currency: isString,
  noreserve: isBoolean,
  timestamp_end: isNumber,
  sold_text: isString,
  country_code: nullable(isString),
  thumbnail_url: nullable(isString),
  excerpt: nullable(isString),
};

export interface ListingsPage {
  itemsTotal: number;
  /** Items as sent, before validation; paging decisions use this, not `items.length`. */
  received: number;
  items: BatListing[];
}

/** Validates a `listings-filter` response body. Throws when the envelope itself has changed. */
export function parseListingsPage(body: unknown): ListingsPage {
  const { items_total: itemsTotal, items } = (body ?? {}) as { items_total?: unknown; items?: unknown };
  if (!isNumber(itemsTotal) || !Array.isArray(items)) {
    throw new Error("listings-filter: response has no items_total or items array; the feed changed shape.");
  }
  const { valid } = validItems(items, LISTING_SHAPE, "listings-filter");
  return { itemsTotal: itemsTotal as number, received: items.length, items: valid };
}

export interface AuctionRow {
  url: string;
  title: string;
  /** Null when the model page is unknown; the insert trigger derives it from the URL. */
  make: string | null;
  model: string | null;
  year: number | null;
  sold_price: number;
  sold_price_usd: number | null;
  currency: string;
  sold_date: string;
  outcome: "sold" | "bid_to";
  has_reserve: boolean;
  reserve_met: boolean;
  mileage: number | null;
  location: string | null;
  photo_url: string | null;
  source: "bringatrailer";
  bat_listing_id: number;
  bat_model_slug: string | null;
}

// BaT's feeds are HTML-escaped: "4&#215;4", "18&#215;10.5&#8243;" wheels,
// "&#8220;King of the Road&#8221;". Named entities seen in WordPress output;
// every numeric entity (decimal or hex) is decoded generically.
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  // A title is one line: a non-breaking space is just a space.
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  prime: "′",
  Prime: "″",
  times: "×",
  deg: "°",
  eacute: "é",
  aacute: "á",
  uuml: "ü",
  ouml: "ö",
};

/**
 * Decodes HTML entities once. Unknown names and out-of-range code points are
 * left as written rather than guessed at; a non-breaking space becomes a space.
 */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES[body] ?? whole;
    const cp = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (!Number.isInteger(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return whole;
    return cp === 0xa0 ? " " : String.fromCodePoint(cp);
  });
}

/** Parses the model directory at https://bringatrailer.com/models/. */
export function parseModelDirectory(html: string): BatModel[] {
  const card =
    /class="previous-listing-image-link" href="https:\/\/bringatrailer\.com\/([a-z0-9-]+)\/([a-z0-9-]+)\/">[\s\S]*?alt="([^"]*)"/g;
  const models = new Map<string, BatModel>();
  for (const [, makeSlug, modelSlug, alt] of html.matchAll(card)) {
    models.set(`${makeSlug}/${modelSlug}`, { makeSlug, modelSlug, name: decodeEntities(alt).trim() });
  }
  return [...models.values()];
}

/**
 * Reads the keyword-page IDs a model page filters on. They appear only in the
 * page's embedded `base_filter` JSON; IDs elsewhere on the directory page
 * (such as the alert bell's) are post IDs and often differ.
 */
export function parseKeywordPages(html: string): number[] {
  const ids = html.match(/"base_filter":\{"keyword_pages":\[([\d,]*)\]/)?.[1];
  return ids ? ids.split(",").filter(Boolean).map(Number) : [];
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Splits a BaT model name into make and model, using the make slug to find the
 * boundary: "Mercedes-Benz 300SL Roadster" with slug "mercedes-benz" gives
 * make "Mercedes-Benz", model "300SL Roadster".
 */
export function splitMakeModel(name: string, makeSlug: string): { make: string; model: string } {
  const words = name.split(/\s+/);
  for (let n = 1; n <= words.length; n++) {
    if (slugify(words.slice(0, n).join(" ")) === makeSlug) {
      return { make: words.slice(0, n).join(" "), model: words.slice(n).join(" ") || name };
    }
  }
  return { make: makeSlug, model: name };
}

/** Best-effort odometer reading from a title or excerpt; miles only. */
export function parseMileage(text: string): number | null {
  const m = text.match(/\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?k?)[\s-]+miles?\b/i);
  if (!m) return null;
  const raw = m[1].toLowerCase().replace(/,/g, "");
  const value = raw.endsWith("k") ? parseFloat(raw) * 1000 : Number(raw);
  return Number.isFinite(value) && value < 2_000_000 ? Math.round(value) : null;
}

export function toAuctionRow(item: BatListing, model: BatModel | null): AuctionRow | null {
  const outcome = item.sold_text.startsWith("Sold for")
    ? "sold"
    : item.sold_text.startsWith("Bid to")
      ? "bid_to"
      : null;
  // Withdrawn and other non-results carry no price signal.
  if (!outcome || !item.current_bid || !item.timestamp_end) return null;
  // auctions.url must be https (auctions_url_https): skip the row rather than fail the batch.
  if (!item.url?.startsWith("https://")) return null;

  const { make, model: modelName } = model
    ? splitMakeModel(model.name, model.makeSlug)
    : { make: null, model: null };
  const year = Number(item.year);
  return {
    url: item.url,
    title: decodeEntities(item.title),
    make,
    model: modelName,
    // A null year is recovered from the URL slug by the auctions_before_insert trigger.
    year: Number.isInteger(year) && year > 1885 ? year : null,
    sold_price: item.current_bid,
    sold_price_usd: item.currency === "USD" ? item.current_bid : null,
    currency: item.currency,
    sold_date: new Date(item.timestamp_end * 1000).toISOString().slice(0, 10),
    outcome,
    has_reserve: !item.noreserve,
    reserve_met: outcome === "sold",
    mileage: parseMileage(item.title) ?? parseMileage(item.excerpt ?? ""),
    location: item.country_code,
    photo_url: item.thumbnail_url?.split("?")[0] ?? null,
    source: "bringatrailer",
    bat_listing_id: item.id,
    bat_model_slug: model ? `${model.makeSlug}/${model.modelSlug}` : null,
  };
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  // Every BaT call is a read (the listings-filter POST included), so retrying is safe.
  const res = await fetchWithRetry(url, { ...init, headers: { "User-Agent": USER_AGENT, ...init.headers } });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${url} failed: HTTP ${res.status}`);
  return res;
}

export async function fetchModelDirectory(): Promise<BatModel[]> {
  const res = await request(`${BASE_URL}/models/`);
  return parseModelDirectory(await res.text());
}

/**
 * Finds which model page a listing belongs to. Listing pages link to their
 * model page (e.g. /porsche/911-carrera-3-2/); the first link that matches a
 * known model wins.
 */
export function parseListingModel(html: string, models: Map<string, BatModel>): BatModel | null {
  for (const [, path] of html.matchAll(/href="https:\/\/bringatrailer\.com\/([a-z0-9-]+\/[a-z0-9-]+)\/"/g)) {
    const model = models.get(path);
    if (model) return model;
  }
  return null;
}

export async function fetchListingModel(url: string, models: Map<string, BatModel>): Promise<BatModel | null> {
  const res = await request(url);
  return parseListingModel(await res.text(), models);
}

export async function fetchKeywordPages(model: BatModel): Promise<number[]> {
  const res = await request(`${BASE_URL}/${model.makeSlug}/${model.modelSlug}/`);
  return parseKeywordPages(await res.text());
}

/** Fetches one page of completed listings, newest first. An empty filter means all of BaT. */
export async function fetchListingsPage(keywordPages: number[], page: number): Promise<ListingsPage> {
  const res = await request(LISTINGS_FILTER, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      page,
      per_page: MAX_PER_PAGE,
      get_items: 1,
      get_stats: 0,
      sort: "td",
      base_filter: { keyword_pages: keywordPages, items_type: "listing" },
      filter: { keyword_pages: [] },
    }),
  });
  return parseListingsPage(await res.json());
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
